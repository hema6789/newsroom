import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const commentSchema = z.object({
  id: z.number(), body: z.string(), created_at: z.string(), author_email: z.string().nullable(), author_role: z.string().nullable(),
}).array();

/** Discussion between the reporter, translators and editors on one translation. */
export function CommentThread({ client, translationId, version = 0 }: { client: SupabaseClient; translationId: string; version?: number }) {
  const [comments, setComments] = useState<z.infer<typeof commentSchema>>([]);
  const [refresh, setRefresh] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void client.rpc('list_editorial_comments', { p_id: translationId }).then(({ data, error: rpcError }) => {
      if (!active) return;
      const parsed = commentSchema.safeParse(data);
      if (rpcError || !parsed.success) setError('Unable to load comments.');
      else { setComments(parsed.data); setError(''); }
    });
    return () => { active = false; };
  }, [client, translationId, refresh, version]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    const { error: rpcError } = await client.rpc('add_editorial_comment', { p_id: translationId, p_body: text });
    setBusy(false);
    if (rpcError) { setError('Could not post the comment.'); return; }
    setText('');
    setRefresh((value) => value + 1);
  }

  return <section className="panel">
    <h2>Comments</h2>
    {error && <p role="alert">{error}</p>}
    {!comments.length && <p className="meta">No comments yet. Use comments to ask for changes or answer questions.</p>}
    <ol className="comments">{comments.map((comment) => <li key={comment.id}>
      <span className="avatar" aria-hidden>{(comment.author_email ?? '?').charAt(0).toUpperCase()}</span>
      <div><p className="comment-head"><strong>{comment.author_email ?? 'Former staff'}</strong>
        {comment.author_role && <span className="meta capitalize"> · {comment.author_role.replace('_', ' ')}</span>}
        <span className="meta"> · {new Date(comment.created_at).toLocaleString()}</span></p>
        <p>{comment.body}</p></div>
    </li>)}</ol>
    <form className="comment-form" onSubmit={send}>
      <input aria-label="Add a comment" placeholder="Add a comment or request changes…" maxLength={1200} value={text} onChange={(event) => setText(event.target.value)} />
      <button disabled={busy || !text.trim()}>Send</button>
    </form>
  </section>;
}
