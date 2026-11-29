import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const mediaSchema = z.object({
  name: z.string(), created_at: z.string(), size: z.number(), uploader_email: z.string().nullable(),
  attached: z.boolean(), mine: z.boolean(),
}).array();
export type Media = z.infer<typeof mediaSchema>[number];
const types: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Loads the newsroom's images with short-lived preview links. */
export function useMedia(client: SupabaseClient, version: number) {
  const [items, setItems] = useState<(Media & { url?: string })[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const { data, error: listError } = await client.rpc('list_newsroom_media', { p_limit: 200 });
      const parsed = mediaSchema.safeParse(data);
      if (listError || !parsed.success) throw new Error('Unable to load the media library.');
      const signed = parsed.data.length
        ? await client.storage.from('news-covers').createSignedUrls(parsed.data.map(({ name }) => name), 600)
        : { data: [] };
      const urls = new Map((signed.data ?? []).map((entry) => [entry.path, entry.signedUrl]));
      if (active) { setItems(parsed.data.map((item) => ({ ...item, url: urls.get(item.name) ?? undefined }))); setError(''); }
    })().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load media.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, version]);
  return { items, error, loading };
}

/** Uploads an image into the uploader's folder and returns its storage path. */
export async function uploadCover(client: SupabaseClient, userId: string, file: File) {
  const extension = types[file.type];
  if (!extension || file.size > 5 * 1024 * 1024) throw new Error('Choose a JPEG, PNG, or WebP image no larger than 5 MB.');
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from('news-covers').upload(path, file, { upsert: false });
  if (error) throw new Error('Unable to upload the image.');
  return path;
}

export function MediaLibrary({ client, userId, canUpload }: { client: SupabaseClient; userId: string; canUpload: boolean }) {
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState<'all' | 'unused' | 'mine'>('all');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const { items, error, loading } = useMedia(client, version);
  const shown = items.filter((item) => tab === 'all' || (tab === 'unused' ? !item.attached : item.mine));

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setStatus('');
    try {
      for (const file of Array.from(files)) await uploadCover(client, userId, file);
      setStatus(`Uploaded ${files.length} image${files.length === 1 ? '' : 's'}.`);
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Upload failed.');
    } finally { setBusy(false); setVersion((value) => value + 1); }
  }
  async function remove(name: string) {
    setBusy(true); setStatus('');
    const { error: removeError } = await client.storage.from('news-covers').remove([name]);
    setStatus(removeError ? 'Unable to delete this image.' : 'Image deleted.');
    setBusy(false); setVersion((value) => value + 1);
  }

  return <section>
    <div className="page-head"><div><h1>Media Library</h1><p className="meta">Cover images for news stories. Images stay private until a story using them is published.</p></div>
      {canUpload && <label className="upload-button">{busy ? 'Uploading…' : '+ Upload images'}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(event) => { void upload(event.target.files); event.target.value = ''; }} /></label>}
    </div>
    <div className="panel">
      <div className="tabs" role="tablist">{(['all', 'unused', 'mine'] as const).map((value) => <button key={value} role="tab"
        aria-selected={tab === value} onClick={() => setTab(value)}>{{ all: 'All media', unused: 'Not used yet', mine: 'My uploads' }[value]}</button>)}</div>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading images…</p>}
      {!loading && !shown.length && <p className="meta">No images here yet.</p>}
      <ul className="media-grid">{shown.map((item) => <li key={item.name}>
        {item.url ? <img src={item.url} alt="" loading="lazy" /> : <div className="media-missing">Preview unavailable</div>}
        <div className="media-meta">
          <span className={`pill ${item.attached ? 'pill-published' : 'pill-archived'}`}>{item.attached ? 'In a story' : 'Not used'}</span>
          <span className="meta">{Math.max(1, Math.round(item.size / 1024))} KB · {new Date(item.created_at).toLocaleDateString()}</span>
          {item.uploader_email && <span className="meta">{item.uploader_email}</span>}
          {item.mine && !item.attached && <button className="link-button" disabled={busy} onClick={() => void remove(item.name)}>Delete</button>}
        </div>
      </li>)}</ul>
    </div>
  </section>;
}
