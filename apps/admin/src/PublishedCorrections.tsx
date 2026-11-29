import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const records = z.object({
  id: z.uuid(), proposed_by: z.uuid().nullable(), title: z.string(), summary: z.string(), body: z.string().nullable(),
  reason: z.string(), decision: z.enum(['pending', 'applied', 'rejected']),
}).array();

type Correction = z.infer<typeof records>[number];
type Story = { id: string; author_id: string | null; title: string; summary: string; body: string | null };
type Props = {
  client: SupabaseClient;
  story: Story;
  staffId: string;
  editor: boolean;
  canPropose: boolean;
};

export function PublishedCorrections({ client, story, staffId, editor, canPropose }: Props) {
  const [items, setItems] = useState<Correction[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [proposing, setProposing] = useState(false);

  useEffect(() => {
    let active = true;
    void client.from('article_corrections').select('id,proposed_by,title,summary,body,reason,decision')
      .eq('translation_id', story.id).order('created_at', { ascending: false }).limit(20)
      .then(({ data, error }) => {
        if (!active) return;
        const parsed = records.safeParse(data);
        if (error || !parsed.success) setError('Unable to load corrections.');
        else setItems(parsed.data);
      });
    return () => { active = false; };
  }, [client, story.id, reload]);

  async function run(change: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError('');
    try {
      const { error } = await change();
      if (error) {
        setError('Unable to save this correction. Check the article status and reviewer permissions.');
        return false;
      }
      setReload((value) => value + 1);
      return true;
    } catch {
      setError('Unable to reach the corrections service.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (await run(() => client.rpc('propose_article_correction', {
      p_id: story.id,
      p_title: String(fields.get('title')),
      p_summary: String(fields.get('summary')),
      p_body: String(fields.get('body')),
      p_reason: String(fields.get('reason')),
    }))) setProposing(false);
  }

  const pending = items.find(({ decision }) => decision === 'pending');
  return <section className="panel">
    <h2>Corrections</h2>
    {error && <p role="alert">{error}</p>}
    {items.map((item) => <details key={item.id} open={item.decision === 'pending'}>
      <summary>{item.decision === 'pending' ? 'Pending correction' : item.decision} · {item.reason}</summary>
      <strong>{item.title}</strong><p>{item.summary}</p>
      {item.body && <p className="article-body">{item.body}</p>}
      {editor && item.decision === 'pending' && item.proposed_by !== staffId && <div className="flex flex-wrap gap-2">
        {story.author_id !== staffId && <button disabled={busy}
          onClick={() => void run(() => client.rpc('decide_article_correction', { p_id: item.id, p_approve: true }))}>
          Verify and apply correction
        </button>}
        <button disabled={busy} onClick={() => void run(() => client.rpc('decide_article_correction', { p_id: item.id, p_approve: false }))}>
          Reject correction
        </button>
      </div>}
    </details>)}
    {canPropose && !pending && (proposing ? <form onSubmit={propose}>
      <label>Corrected headline<input name="title" defaultValue={story.title} maxLength={160} required /></label>
      <label>Corrected summary<textarea name="summary" defaultValue={story.summary} maxLength={1200} required /></label>
      <label>Corrected full article<textarea name="body" defaultValue={story.body ?? ''} maxLength={30000} /></label>
      <label>Public correction note<textarea name="reason" maxLength={1200} required /></label>
      <div className="flex flex-wrap gap-2"><button disabled={busy}>Submit correction</button>
        <button type="button" onClick={() => setProposing(false)}>Cancel</button></div>
    </form> : <button type="button" onClick={() => setProposing(true)}>Propose correction</button>)}
    {!items.length && !canPropose && <p>No corrections.</p>}
  </section>;
}
