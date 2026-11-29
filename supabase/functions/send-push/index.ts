import { createClient } from 'npm:@supabase/supabase-js@2';

// Sends due push notifications through the Expo push service.
// Callers: an editor's newsroom session (right after creating a notification),
// or a scheduler presenting PUSH_CRON_SECRET (for notifications scheduled for later).

const expoUrl = 'https://exp.host/--/api/v2/push/send';
const batchSize = 100; // Expo accepts at most 100 messages per request.
const pageSize = 1000;

type Claimed = { id: string; language: string; district: string | null; title: string; body: string; translation_id: string | null };
type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  const allowedOrigin = Deno.env.get('NEWSROOM_ORIGIN') ?? 'http://localhost:5173';
  const headers = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });
  if (origin && origin !== allowedOrigin) return reply(403, { error: 'Origin unavailable' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Use POST' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return reply(503, { error: 'Push delivery is unavailable.' });

  // Authorize: scheduler secret, or a signed-in editor.
  const cronSecret = Deno.env.get('PUSH_CRON_SECRET');
  const presented = request.headers.get('x-cron-secret');
  let authorized = Boolean(cronSecret && presented && constantTimeEqual(presented, cronSecret));
  if (!authorized) {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!token) return reply(401, { error: 'Sign in to send notifications.' });
    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const identity = await client.auth.getUser(token);
    if (identity.error) return reply(401, { error: 'Staff session could not be verified.' });
    const staff = await client.from('staff').select('role').eq('user_id', identity.data.user.id).maybeSingle();
    authorized = !staff.error && ['editor', 'admin', 'super_admin'].includes(staff.data?.role ?? '');
    if (!authorized) return reply(403, { error: 'Editor role required.' });
  }

  const service = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const claimed = await service.rpc('claim_due_push_notifications', { p_limit: 10 });
  if (claimed.error) return reply(500, { error: 'Could not read due notifications.' });

  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const expoHeaders: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (expoToken) expoHeaders.Authorization = `Bearer ${expoToken}`;

  const results: { id: string; recipients: number }[] = [];
  for (const item of (claimed.data ?? []) as Claimed[]) {
    let recipients = 0;
    let after = '';
    for (;;) {
      let query = service.from('push_devices').select('token').eq('language', item.language)
        .gt('token', after).order('token').limit(pageSize);
      if (item.district) query = query.eq('district', item.district);
      const page = await query;
      if (page.error || !page.data.length) break;
      const tokens = page.data.map(({ token }) => token as string);
      after = tokens[tokens.length - 1];

      for (let i = 0; i < tokens.length; i += batchSize) {
        const batch = tokens.slice(i, i + batchSize);
        const messages = batch.map((to) => ({
          to, title: item.title, body: item.body, sound: 'default', channelId: 'news', priority: 'high',
          data: { notification_id: item.id, translation_id: item.translation_id },
        }));
        try {
          const response = await fetch(expoUrl, { method: 'POST', headers: expoHeaders, body: JSON.stringify(messages) });
          if (!response.ok) continue;
          const tickets = ((await response.json()).data ?? []) as Ticket[];
          const stale = batch.filter((_, index) => tickets[index]?.details?.error === 'DeviceNotRegistered');
          recipients += tickets.filter((ticket) => ticket.status === 'ok').length;
          if (stale.length) await service.from('push_devices').delete().in('token', stale);
        } catch {
          // Network failure for this batch: skip it rather than risk a duplicate send.
        }
      }
      if (tokens.length < pageSize) break;
    }
    await service.rpc('record_push_delivery', { p_id: item.id, p_recipients: recipients });
    results.push({ id: item.id, recipients });
  }
  return reply(200, { sent: results });
});
