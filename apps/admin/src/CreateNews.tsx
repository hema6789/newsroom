import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames } from '@jagruthi/shared';
import type { Language, Taxonomy } from '@jagruthi/shared';
import { uploadCover, useMedia } from './MediaLibrary';
import mark from './assets/region-mark.png';

type Draft = { title: string; summary: string; body: string };
export type NewStory = {
  translations: ({ language: Language } & Draft)[];
  sourceUrl: string; isDemo: boolean; district: string | null; category: string | null; coverPath: string | null;
};
const languages = Object.keys(languageNames) as Language[];
const empty: Record<Language, Draft> = { te: { title: '', summary: '', body: '' }, en: { title: '', summary: '', body: '' }, hi: { title: '', summary: '', body: '' } };
const steps = ['Content', 'Media', 'Category & Location', 'Preview'] as const;

function PhonePreview({ language, draft, cover, district, category }: {
  language: Language; draft: Draft; cover?: string; district?: string; category?: string;
}) {
  return <div className="phone" aria-label="Mobile preview">
    <div className="phone-screen">
      <div className="phone-head"><img src={mark} alt="" /><span lang="te">రాయలసీమ <b>జాగృతి</b></span></div>
      {cover ? <img className="phone-cover" src={cover} alt="" /> : <div className="phone-cover phone-cover-empty">No cover image</div>}
      <div className="phone-body">
        {(district || category) && <p className="phone-tags">{[district, category].filter(Boolean).join(' · ')}</p>}
        <h3 lang={language}>{draft.title || 'Headline appears here'}</h3>
        <p lang={language}>{draft.summary || 'The short summary readers see in the feed appears here.'}</p>
        <p className="meta">Rayalaseema Jagruthi · just now</p>
      </div>
    </div>
  </div>;
}

export function CreateNews({ client, userId, districts, categories, busy, onSave }: {
  client: SupabaseClient; userId: string; districts: Taxonomy[]; categories: Taxonomy[]; busy: boolean;
  onSave: (story: NewStory) => Promise<boolean>;
}) {
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<Language>('te');
  const [drafts, setDrafts] = useState(empty);
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [isDemo, setIsDemo] = useState(false);
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const media = useMedia(client, mediaVersion);
  const mine = media.items.filter((item) => item.mine);

  const coverUrl = mine.find((item) => item.name === coverPath)?.url;

  const filled = languages.filter((code) => drafts[code].title.trim() || drafts[code].summary.trim() || drafts[code].body.trim());
  const complete = filled.length > 0 && filled.every((code) => drafts[code].title.trim() && drafts[code].summary.trim());
  let validUrl = false;
  try { validUrl = ['http:', 'https:'].includes(new URL(sourceUrl).protocol); } catch { validUrl = false; }
  const checks = [
    { ok: complete, text: 'Headline and summary in at least one language' },
    { ok: validUrl, text: 'Source URL (http or https)' },
    { ok: Boolean(coverPath), text: 'Cover image (recommended)', optional: true },
    { ok: Boolean(district && category), text: 'District and category (recommended)', optional: true },
  ];
  const ready = complete && validUrl;
  const previewLanguage = filled.includes(language) ? language : filled[0] ?? language;
  const name = (list: Taxonomy[], slug: string) => list.find((item) => item.slug === slug)?.[previewLanguage];
  const update = (field: keyof Draft, value: string) => setDrafts((current) => ({ ...current, [language]: { ...current[language], [field]: value } }));

  async function chooseFile(file?: File) {
    if (!file) return;
    setUploading(true); setStatus('');
    try {
      const path = await uploadCover(client, userId, file);
      setCoverPath(path);
      setMediaVersion((value) => value + 1);
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Upload failed.');
    } finally { setUploading(false); }
  }

  async function save() {
    if (!ready) { setStatus('Complete the required items before saving.'); return; }
    const saved = await onSave({
      translations: filled.map((code) => ({ language: code, ...drafts[code] })),
      sourceUrl, isDemo, district: district || null, category: category || null, coverPath,
    });
    if (saved) {
      setDrafts(empty); setDistrict(''); setCategory(''); setSourceUrl(''); setIsDemo(false); setCoverPath(null); setStep(0);
    }
  }

  return <section>
    <div className="page-head"><div><h1>Create News</h1><p className="meta">Write the story, add a cover, choose where it belongs, then save it as a draft for review.</p></div></div>
    <div className="create-layout">
      <div className="panel">
        <ol className="stepper">{steps.map((label, index) => <li key={label}>
          <button type="button" aria-current={step === index ? 'step' : undefined} onClick={() => setStep(index)}>
            <span className="step-number">{index + 1}</span>{label}</button>
        </li>)}</ol>

        {step === 0 && <div>
          <div className="tabs" role="tablist" aria-label="Language">{languages.map((code) => <button type="button" key={code} role="tab"
            aria-selected={language === code} onClick={() => setLanguage(code)}>
            {languageNames[code]}{code === 'te' ? ' (Primary)' : ''}{filled.includes(code) ? ' ✓' : ''}</button>)}</div>
          <fieldset key={language}><legend lang={language}>{languageNames[language]}</legend>
            <label>Headline *<input lang={language} maxLength={160} value={drafts[language].title} onChange={(event) => update('title', event.target.value)} /></label>
            <label>Short summary *<textarea lang={language} maxLength={1200} rows={3} value={drafts[language].summary} onChange={(event) => update('summary', event.target.value)} /></label>
            <label>Full article<textarea lang={language} maxLength={30000} rows={8} value={drafts[language].body} onChange={(event) => update('body', event.target.value)} /></label>
          </fieldset>
          <p className="meta">Fill any language you have. Each language is reviewed and published on its own.</p>
        </div>}

        {step === 1 && <div>
          <h2>Cover image</h2>
          <label className="dropzone">{uploading ? 'Uploading…' : 'Click to upload an image'}<span className="meta">JPEG, PNG or WebP, up to 5 MB</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ''; }} /></label>
          {mine.length > 0 && <><h3 className="mt-4">Or choose one of your uploads</h3>
            <ul className="media-grid small">{mine.map((item) => <li key={item.name}>
              <button type="button" className={`media-pick ${coverPath === item.name ? 'picked' : ''}`} onClick={() => setCoverPath(item.name)} aria-pressed={coverPath === item.name}>
                {item.url ? <img src={item.url} alt="" /> : 'Image'}</button>
            </li>)}</ul></>}
          {coverPath && <button type="button" className="ghost mt-3" onClick={() => setCoverPath(null)}>Remove cover</button>}
        </div>}

        {step === 2 && <div className="grid gap-x-6 md:grid-cols-2">
          <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">Choose a category</option>{categories.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}</select></label>
          <label>District<select value={district} onChange={(event) => setDistrict(event.target.value)}>
            <option value="">All of Rayalaseema</option>{districts.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}</select></label>
          <label className="md:col-span-2">Source URL *<input type="url" maxLength={2048} value={sourceUrl} placeholder="https://" onChange={(event) => setSourceUrl(event.target.value)} /></label>
          <label className="inline-label md:col-span-2"><input type="checkbox" checked={isDemo} onChange={(event) => setIsDemo(event.target.checked)} /> Demonstration content (shown with a “demo” label)</label>
          <p className="meta md:col-span-2">Choose “Breaking News” as the category to show the story as breaking in the app.</p>
        </div>}

        {step === 3 && <div>
          <h2>Ready to save?</h2>
          <ul className="checklist">{checks.map((check) => <li key={check.text} className={check.ok ? 'ok' : check.optional ? 'optional' : 'missing'}>
            {check.ok ? '✓' : check.optional ? '○' : '✕'} {check.text}</li>)}</ul>
          <p className="meta">Saving creates a draft. Submit it for review from the News list; an editor then approves and publishes it.</p>
        </div>}

        {status && <p role="alert">{status}</p>}
        <div className="wizard-actions">
          <button type="button" className="ghost" disabled={step === 0} onClick={() => setStep((value) => value - 1)}>Back</button>
          {step < steps.length - 1 && <button type="button" className="ghost" onClick={() => setStep((value) => value + 1)}>Next</button>}
          <button type="button" disabled={busy || !ready} onClick={() => void save()}>{busy ? 'Saving…' : 'Save draft'}</button>
        </div>
      </div>
      <aside className="preview-column"><p className="meta">Live mobile preview{filled.length > 1 ? ` · ${languageNames[previewLanguage]}` : ''}</p>
        <PhonePreview language={previewLanguage} draft={drafts[previewLanguage]} cover={coverUrl}
          district={district ? name(districts, district) : undefined} category={category ? name(categories, category) : undefined} />
      </aside>
    </div>
  </section>;
}
