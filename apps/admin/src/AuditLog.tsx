import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const eventSchema = z.object({
  id: z.number(), created_at: z.string(), actor_email: z.string().nullable(), action: z.string(),
  entity: z.string(), entity_id: z.string().nullable(), summary: z.string().nullable(), ip: z.string().nullable(),
}).array();
type Event = z.infer<typeof eventSchema>[number];

const actions: Record<string, string> = {
  created: 'Created', edited: 'Edited', review: 'Submitted for review', approved: 'Approved', published: 'Published',
  scheduled: 'Scheduled', draft: 'Returned to draft', rejected: 'Rejected', archived: 'Archived', retracted: 'Retracted',
  comment: 'Comment', notification: 'Notification', staff_added: 'Staff added', staff_removed: 'Staff removed',
  role_changed: 'Role changed', settings_changed: 'Settings changed',
};

export function AuditLog({ client }: { client: SupabaseClient }) {
  const [events, setEvents] = useState<Event[]>([]);
  const [action, setAction] = useState('');
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(before?: number) {
    setBusy(true);
    const { data, error: rpcError } = await client.rpc('list_audit_events', { p_limit: 100, p_before: before ?? null, p_action: action || null });
    const parsed = eventSchema.safeParse(data);
    setBusy(false);
    if (rpcError || !parsed.success) { setError('Unable to load the audit log.'); return; }
    setError('');
    setEvents((current) => before ? [...current, ...parsed.data] : parsed.data);
    setMore(parsed.data.length === 100);
  }
  useEffect(() => { void load(); }, [client, action]);

  return <section>
    <div className="page-head"><div><h1>Audit Logs</h1><p className="meta">Every editorial, staff and settings action, newest first.</p></div>
      <select aria-label="Action" className="w-auto" value={action} onChange={(event) => setAction(event.target.value)}>
        <option value="">All actions</option>
        {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></div>
    <div className="panel">
      {error && <p role="alert">{error}</p>}
      {!events.length && !busy && <p className="meta">No activity recorded yet.</p>}
      {events.length > 0 && <table className="news-table">
        <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th><th>IP</th></tr></thead>
        <tbody>{events.map((event) => <tr key={event.id}>
          <td className="whitespace-nowrap">{new Date(event.created_at).toLocaleString()}</td>
          <td>{event.actor_email ?? 'System'}</td>
          <td><strong>{actions[event.action] ?? event.action}</strong></td>
          <td>{event.summary}</td>
          <td className="meta">{event.ip ?? '—'}</td>
        </tr>)}</tbody>
      </table>}
      {more && <button className="ghost mt-3" disabled={busy} onClick={() => void load(events.at(-1)?.id)}>Load older</button>}
    </div>
  </section>;
}
