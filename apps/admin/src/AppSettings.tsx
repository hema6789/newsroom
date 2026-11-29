import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames } from '@jagruthi/shared';
import { z } from 'zod';

const settingsSchema = z.object({
  app_name: z.string(), tagline: z.string(), default_language: z.enum(['te', 'en', 'hi']),
  contact_email: z.string().nullable(), privacy_url: z.string().nullable(), terms_url: z.string().nullable(),
  allow_sharing: z.boolean(), show_source: z.boolean(), updated_at: z.string(),
});
type Settings = z.infer<typeof settingsSchema>;

export function AppSettings({ client }: { client: SupabaseClient }) {
  const [settings, setSettings] = useState<Settings>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void client.rpc('public_app_settings').then(({ data, error }) => {
      if (!active) return;
      const parsed = settingsSchema.safeParse(data);
      if (error || !parsed.success) setStatus('Unable to load settings.');
      else setSettings(parsed.data);
    });
    return () => { active = false; };
  }, [client, version]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setStatus('');
    const { error } = await client.rpc('update_app_settings', { p_settings: {
      app_name: fields.get('app_name'), tagline: fields.get('tagline'), default_language: fields.get('default_language'),
      contact_email: fields.get('contact_email'), privacy_url: fields.get('privacy_url'), terms_url: fields.get('terms_url'),
      allow_sharing: fields.has('allow_sharing'), show_source: fields.has('show_source'),
    } });
    setBusy(false);
    setStatus(error ? 'Could not save. Check that links start with https:// and the email is valid.' : 'Settings saved. The app picks them up within a few minutes.');
    if (!error) setVersion((value) => value + 1);
  }

  return <section>
    <div className="page-head"><div><h1>Settings</h1><p className="meta">App-wide settings that the mobile app reads.</p></div></div>
    {!settings ? <p role="status">{status || 'Loading settings…'}</p> : <form className="panel" onSubmit={save} key={settings.updated_at}>
      <div className="grid gap-x-8 lg:grid-cols-2">
        <div>
          <h2>General</h2>
          <label>Application name<input name="app_name" defaultValue={settings.app_name} maxLength={60} required /></label>
          <label>Tagline<input name="tagline" defaultValue={settings.tagline} maxLength={120} /></label>
          <label>Default language for new readers<select name="default_language" defaultValue={settings.default_language}>
            {Object.entries(languageNames).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select></label>
          <label>Contact email<input name="contact_email" type="email" defaultValue={settings.contact_email ?? ''} /></label>
        </div>
        <div>
          <h2>Reader experience</h2>
          <label className="inline-label toggle"><input type="checkbox" name="allow_sharing" defaultChecked={settings.allow_sharing} /> Enable article sharing</label>
          <label className="inline-label toggle"><input type="checkbox" name="show_source" defaultChecked={settings.show_source} /> Show source attribution on articles</label>
          <h2 className="mt-6">Legal pages</h2>
          <label>Privacy policy URL<input name="privacy_url" type="url" placeholder="https://…/privacy.html" defaultValue={settings.privacy_url ?? ''} /></label>
          <label>Terms of use URL<input name="terms_url" type="url" placeholder="https://…/terms.html" defaultValue={settings.terms_url ?? ''} /></label>
        </div>
      </div>
      {status && <p role="status">{status}</p>}
      <div className="flex gap-2"><button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="reset" className="ghost">Cancel</button></div>
      <p className="meta mt-3">Last updated {new Date(settings.updated_at).toLocaleString()}</p>
    </form>}
  </section>;
}
