import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames, languageSchema } from '@jagruthi/shared';
import type { Taxonomy } from '@jagruthi/shared';
import { z } from 'zod';

const advertisement = z.object({
  id: z.uuid(), owner_id: z.uuid().nullable(), title: z.string(),
  destination_url: z.string(), image_url: z.string().nullable(),
  language: languageSchema, district: z.string().nullable(),
  placement: z.enum(['banner', 'in_feed']), enabled: z.boolean(),
  starts_at: z.string(), ends_at: z.string(),
});
const httpsUrl = z.url({ protocol: /^https$/ }).max(2048);

function localDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function AdvertisementManager({ client, admin, districts }: {
  client: SupabaseClient; admin: boolean; districts: Taxonomy[];
}) {
  const [ads, setAds] = useState<z.infer<typeof advertisement>[]>([]);
  const [advertisers, setAdvertisers] = useState<{ user_id: string; email: string }[]>([]);
  const [active, setActive] = useState('');
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let activeRequest = true;
    const load = async () => {
      setLoading(true);
      try {
        const result = await client.from('advertisements')
          .select('id,owner_id,title,destination_url,image_url,language,district,placement,enabled,starts_at,ends_at')
          .order('created_at', { ascending: false }).limit(100);
        if (result.error) throw result.error;
        const items = advertisement.array().parse(result.data);
        let people: typeof advertisers = [];
        if (admin) {
          const roster = await client.rpc('list_newsroom_staff');
          const parsed = z.object({ user_id: z.uuid(), email: z.string().nullable(), role: z.string() }).array().parse(roster.data);
          people = parsed.flatMap((item) => item.role === 'advertiser' && item.email
            ? [{ user_id: item.user_id, email: item.email }] : []);
        }
        if (activeRequest) {
          setAds(items);
          setAdvertisers(people);
        }
      } catch {
        if (activeRequest) setFeedback('Unable to load advertisements.');
      } finally {
        if (activeRequest) setLoading(false);
      }
    };
    void load();
    return () => { activeRequest = false; };
  }, [admin, client, version]);

  const selected = ads.find(({ id }) => id === active);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const destination = httpsUrl.safeParse(form.get('destination'));
    const rawImage = String(form.get('image') ?? '').trim();
    const image = rawImage ? httpsUrl.safeParse(rawImage) : null;
    const starts = new Date(String(form.get('start')));
    const ends = new Date(String(form.get('end')));
    if (!destination.success || image?.success === false || !Number.isFinite(starts.getTime())
      || !Number.isFinite(ends.getTime()) || ends <= starts) {
      setFeedback('Enter HTTPS links and a valid start and end time.');
      return;
    }

    setBusy(true);
    setFeedback('');
    try {
      const { data, error } = await client.rpc('save_advertisement', {
        p_id: selected?.id ?? null, p_owner_id: form.get('owner') || null,
        p_title: form.get('title'), p_destination_url: new URL(destination.data).href,
        p_image_url: image?.data ? new URL(image.data).href : null,
        p_language: form.get('language'), p_district: form.get('district') || null,
        p_placement: form.get('placement'), p_enabled: form.has('enabled'),
        p_starts_at: starts.toISOString(), p_ends_at: ends.toISOString(),
      });
      if (error) throw error;
      setActive(String(data));
      setVersion((value) => value + 1);
      setFeedback(admin ? 'Advertisement saved.' : 'Changes saved. An administrator can enable delivery.');
    } catch {
      setFeedback('Unable to save this advertisement.');
    } finally {
      setBusy(false);
    }
  }

  return <section id="advertisements" className="panel mt-5">
    <h2>Advertisements</h2>
    {loading && <p role="status">Loading advertisements…</p>}
    {!loading && !ads.length && <p>No advertisements are assigned.</p>}
    {ads.length > 0 && <label>Campaign<select value={active} onChange={(event) => setActive(event.target.value)}>
      <option value="">{admin ? 'New advertisement' : 'Select an advertisement'}</option>
      {ads.map(({ id, title, enabled }) => <option key={id} value={id}>{title} · {enabled ? 'Enabled' : 'Disabled'}</option>)}
    </select></label>}
    {(admin || selected) && <form onSubmit={save} key={`${active}-${version}`}>
      <label>Campaign title<input name="title" defaultValue={selected?.title} maxLength={120} required /></label>
      <label>Destination URL<input name="destination" type="url" defaultValue={selected?.destination_url} required /></label>
      <label>Image URL<input name="image" type="url" defaultValue={selected?.image_url ?? ''} /></label>
      {admin && <label>Assigned advertiser<select name="owner" defaultValue={selected?.owner_id ?? ''}>
        <option value="">Unassigned</option>
        {advertisers.map(({ user_id, email }) => <option key={user_id} value={user_id}>{email}</option>)}
      </select></label>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label>Language<select name="language" defaultValue={selected?.language ?? 'te'}>
          {Object.entries(languageNames).map(([code, name]) => <option value={code} key={code}>{name}</option>)}
        </select></label>
        <label>District<select name="district" defaultValue={selected?.district ?? ''}>
          <option value="">All districts</option>{districts.map(({ slug, en }) => <option value={slug} key={slug}>{en}</option>)}
        </select></label>
        <label>Placement<select name="placement" defaultValue={selected?.placement ?? 'banner'}>
          <option value="banner">Banner</option><option value="in_feed">In feed</option>
        </select></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Start (local time)<input type="datetime-local" name="start" defaultValue={localDate(selected?.starts_at)} required /></label>
        <label>End (local time)<input type="datetime-local" name="end" defaultValue={localDate(selected?.ends_at)} required /></label>
      </div>
      {admin && <label className="inline-label"><input type="checkbox" name="enabled" defaultChecked={selected?.enabled} /> Enable delivery</label>}
      <button disabled={busy || loading}>Save advertisement</button>
    </form>}
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}
