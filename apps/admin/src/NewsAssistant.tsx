import { useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames } from '@jagruthi/shared';
import { z } from 'zod';

const resultSchema = z.object({ suggestion: z.string().min(1) });

export function NewsAssistant({ client }: { client: SupabaseClient }) {
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const [feedback, setFeedback] = useState('');

  async function suggest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setFeedback('');
    try {
      const { data, error } = await client.functions.invoke('news-assist', { body: Object.fromEntries(form) });
      if (error) {
        const response = error.context;
        const message = response instanceof Response
          ? z.object({ error: z.string() }).safeParse(await response.json().catch(() => null))
          : null;
        throw new Error(message?.success ? message.data.error : 'The assistant is unavailable. Continue with manual editing.');
      }
      setSuggestion(resultSchema.parse(data).suggestion);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to get a suggestion.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel mt-5" id="news-assistant">
    <h2>AI news assistant</h2>
    <p>Send selected text to the configured provider and verify its suggestion before adding it to an article.</p>
    <form onSubmit={suggest}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Action<select name="operation">
          <option value="headline">Suggest headlines</option><option value="summary">Summarize</option>
          <option value="translation">Translate</option><option value="grammar">Correct grammar</option>
          <option value="category">Suggest category</option><option value="tags">Suggest tags</option>
          <option value="seo">Suggest SEO metadata</option>
        </select></label>
        <label>Output language<select name="language" defaultValue="te">
          {Object.entries(languageNames).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select></label>
      </div>
      <label>Source text<textarea name="content" required minLength={10} maxLength={8000} rows={4} /></label>
      <button disabled={busy}>{busy ? 'Requesting suggestion…' : 'Get suggestion'}</button>
    </form>
    {feedback && <p role="alert">{feedback}</p>}
    {suggestion && <label>Editable suggestion<textarea value={suggestion} rows={6} onChange={(event) => setSuggestion(event.target.value)} /></label>}
  </section>;
}
