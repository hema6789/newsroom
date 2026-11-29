import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames } from '@jagruthi/shared';
import type { Language, Taxonomy } from '@jagruthi/shared';
import { z } from 'zod';

const notificationList = z.object({
  id: z.uuid(), title: z.string(), active: z.boolean(), visible_from: z.string(),
}).array();
type Published = { id: string; title: string; language: Language };

export function NotificationManager({ client, districts, published }: {
  client: SupabaseClient; districts: Taxonomy[]; published: Published[];
}) {
  const [language, setLanguage] = useState<Language>('te');
  const [items, setItems] = useState<z.infer<typeof notificationList>>([]);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    void client.from('news_notifications').select('id,title,active,visible_from')
      .order('visible_from', { ascending: false }).limit(50).then(({ data, error }) => {
        if (!active) return;
        const parsed = notificationList.safeParse(data);
        if (error || !parsed.success) setStatus('Unable to load notifications.');
        else setItems(parsed.data);
      });
    return () => { active = false; };
  }, [client, version]);

  async function mutate(run: () => PromiseLike<{ error: unknown }>, success: string) {
    setBusy(true);
    setStatus('');
    try {
      const { error } = await run();
      if (error) throw error;
      setStatus(success);
      setVersion((value) => value + 1);
      return true;
    } catch {
      setStatus('Could not update the notification.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const time = fields.get('visibleFrom') ? new Date(String(fields.get('visibleFrom'))) : new Date();
    if (!Number.isFinite(time.getTime())) {
      setStatus('Choose a valid publication time.');
      return;
    }
    if (await mutate(() => client.rpc('create_news_notification', {
      p_translation_id: fields.get('story') || null,
      p_language: language,
      p_district: fields.get('district') || null,
      p_title: fields.get('title'),
      p_body: fields.get('body'),
      p_visible_from: time.toISOString(),
    }), 'In-app notification created.')) form.reset();
  }

  return <section className="panel mt-5" id="news-notifications">
    <h2>Notifications</h2>
    <form onSubmit={create}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
          {Object.entries(languageNames).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select></label>
        <label>District<select name="district"><option value="">All districts</option>
          {districts.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}
        </select></label>
      </div>
      <label>Title<input name="title" maxLength={120} required /></label>
      <label>Message<textarea name="body" maxLength={600} required /></label>
      <label>Linked published story<select name="story" key={language}><option value="">No linked story</option>
        {published.filter((story) => story.language === language).map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select></label>
      <label>Visible from (optional, local time)<input name="visibleFrom" type="datetime-local" /></label>
      <button disabled={busy}>Create in-app notification</button>
    </form>
    {status && <p role="status">{status}</p>}
    {items.length > 0 && <ul className="grid gap-2 mt-4">{items.map(({ id, title, active, visible_from }) => <li key={id}>
      <strong>{title}</strong><span className="meta"> · {new Date(visible_from).toLocaleString()}</span>
      {active ? <button className="ml-2" disabled={busy} onClick={() => void mutate(() =>
        client.rpc('hide_news_notification', { p_id: id }), 'Notification hidden.')}>Hide</button> : <span> · Hidden</span>}
    </li>)}</ul>}
  </section>;
}
