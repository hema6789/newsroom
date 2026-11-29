import { createClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { z } from 'zod';
import { articleInputSchema, brand, languageNames, languageSchema, statusSchema, taxonomySchema, translationInputSchema } from '@jagruthi/shared';
import type { Action, Taxonomy } from '@jagruthi/shared';
import { TaxonomyManager } from './TaxonomyManager';
import { NewsAssistant } from './NewsAssistant';
import { PublishedCorrections } from './PublishedCorrections';
import { ReaderReports } from './ReaderReports';
import { NotificationManager } from './NotificationManager';
import { AdvertisementManager } from './AdvertisementManager';
import { StaffManager, roleSchema } from './StaffManager';
import './styles.css';

const parsed = z.object({
  VITE_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
}).safeParse(import.meta.env);

const historySchema = z.object({
  id: z.number(),
  action: z.enum(['created', 'edited', 'status_changed']),
  from_status: statusSchema.nullable(),
  to_status: statusSchema,
  previous_content: z.object({ title: z.string(), summary: z.string(), body: z.string().nullish() }).nullable(),
  created_at: z.string(),
});
type HistoryEvent = z.infer<typeof historySchema>;

const staffSchema = z.object({ id: z.uuid(), role: roleSchema });
const articleSchema = z.object({
  id: z.uuid(), article_id: z.uuid(), author_id: z.uuid().nullable(), title: z.string(), summary: z.string(), body: z.string().nullable(),
  source_url: z.url({ protocol: /^https?$/ }), language: languageSchema,
  status: statusSchema, is_demo: z.boolean(), scheduled_at: z.string().nullable(),
});
type Article = z.infer<typeof articleSchema>;
type Staff = z.infer<typeof staffSchema>;

const supabase = parsed.success
  ? createClient(parsed.data.VITE_SUPABASE_URL, parsed.data.VITE_SUPABASE_PUBLISHABLE_KEY)
  : null;

function requireClient() {
  if (!supabase) throw new Error('The newsroom environment is incomplete.');
  return supabase;
}

function App() {
  const [token, setToken] = useState<string | null | undefined>();
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => setToken(session?.access_token ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  return <>
    <header><div className="container flex flex-wrap items-center justify-between gap-4">
      <div><p lang="te" className="brand">రాయలసీమ జాగృతి</p><strong>Jagruthi Newsroom</strong></div><p className="tagline">{brand.tagline}</p>
      {token && <button className="secondary" onClick={() => void supabase?.auth.signOut()}>Sign out</button>}
    </div></header>
    <main className={token ? "newsroom-container" : "container"}>
      {!supabase ? <p role="alert">Configure the newsroom environment to continue.</p>
        : token === undefined ? <p role="status">Restoring session…</p>
        : token ? <Newsroom token={token} /> : <SignIn />}
    </main>
  </>;
}

function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await supabase?.auth.signInWithPassword({
        email: String(fields.get('email')), password: String(fields.get('password')),
      });
      if (result?.error) setError('Sign-in failed. Check your staff credentials and try again.');
    } catch {
      setError('Unable to reach the sign-in service.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel mx-auto max-w-md" onSubmit={signIn}>
    <h1>Staff sign-in</h1>
    <label>Email<input type="email" name="email" autoComplete="username" required /></label>
    <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
    {error && <p role="alert">{error}</p>}
    <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
  </form>;
}

function Newsroom({ token }: { token: string }) {
  const [staff, setStaff] = useState<Staff>();
  const [articles, setArticles] = useState<Article[]>([]);
  const [assignees, setAssignees] = useState<{ user_id: string; email: string }[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [districts, setDistricts] = useState<Taxonomy[]>([]);
  const [categories, setCategories] = useState<Taxonomy[]>([]);
  const [cover, setCover] = useState<string>();
  const [comments, setComments] = useState<{ id: number; body: string }[]>([]);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<'all' | Article['status']>('all');
  const [selectedId, setSelectedId] = useState<string>();
  const [query, setQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const client = requireClient();
        const { data: user, error: authError } = await client.auth.getUser(token);
        if (authError) throw new Error('Unable to verify the staff session.');
        const { data: member, error: memberError } = await client.from('staff')
          .select('user_id,role').eq('user_id', user.user.id).maybeSingle();
        if (memberError) throw new Error('Unable to load staff access.');
        if (!member) throw new Error('Newsroom access required.');
        const profile = staffSchema.parse({ id: member.user_id, role: member.role });
        const { data, error } = profile.role === 'advertiser' ? { data: [], error: null }
          : await client.from('article_translations')
          .select('id,article_id,author_id,title,summary,source_url,language,status,is_demo,scheduled_at,body')
          .order('created_at', { ascending: false }).order('id').limit(100);
        if (error) throw new Error('Unable to load articles.');
        const stories = articleSchema.array().parse(data);
        const assignmentsResult = profile.role === 'advertiser' ? { data: [], error: null }
          : await client.from('translation_assignments').select('translation_id,translator_id');
        const assigned = z.object({ translation_id: z.uuid(), translator_id: z.uuid() }).array().parse(assignmentsResult.data ?? []);
        const assignmentMap = Object.fromEntries(assigned.map((entry) => [entry.translation_id, entry.translator_id]));
        const available = ['editor', 'admin', 'super_admin'].includes(profile.role)
          ? await client.rpc('list_translators') : { data: [] };
        const translators = z.object({ user_id: z.uuid(), email: z.string() }).array().parse(available.data ?? []);
        const newsroomStories = profile.role === 'translator' ? stories.filter(({ id }) => assignmentMap[id] === profile.id) : stories;
        const [districtList, categoryList] = await Promise.all([
          client.from('districts').select('slug,en,te,hi').order('en'),
          client.from('categories').select('slug,en,te,hi').order('en'),
        ]);
        if (districtList.error || categoryList.error) throw new Error('Unable to load locations and categories.');
        if (active) {
          setStaff(profile);
          setArticles(newsroomStories);
          setAssignees(translators);
          setAssignments(assignmentMap);
          setDistricts(taxonomySchema.array().parse(districtList.data));
          setCategories(taxonomySchema.array().parse(categoryList.data));
        }
      } catch (error) {
        if (active) {
          setStaff(undefined);
          setArticles([]);
          setLoadError(error instanceof Error ? error.message : 'Unable to load the newsroom.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [token, refresh]);

  async function mutate(run: () => PromiseLike<{ error: { code: string } | null }>) {
    setBusy(true);
    setActionError('');
    try {
      const { error } = await run();
      if (error) throw new Error(error.code === '42501' ? 'This action requires additional staff permissions.'
        : error.code === '55000' ? 'This editorial action is unavailable for the current status.'
          : 'Unable to save the change. Review the article fields and try again.');
      setRefresh((value) => value + 1);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to save the change.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = articleInputSchema.safeParse({
      sourceUrl: fields.get('sourceUrl'),
      translations: Object.keys(languageNames).map((language) => ({
        language,
        title: String(fields.get(`${language}-title`) ?? '').trim(),
        summary: String(fields.get(`${language}-summary`) ?? '').trim(),
        body: String(fields.get(`${language}-body`) ?? '').trim(),
      })).filter(({ title, summary, body }) => title || summary || body),
      isDemo: fields.has('isDemo'),
    });
    if (!input.success) {
      setActionError('Enter a headline, summary, and valid HTTP or HTTPS source URL.');
      return;
    }
    const uploaded = fields.get('cover');
    const extension = uploaded instanceof File
      ? { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[uploaded.type]
      : undefined;
    if (uploaded instanceof File && uploaded.size && (!extension || uploaded.size > 5 * 1024 * 1024)) {
      setActionError('Choose a JPEG, PNG, or WebP image no larger than 5 MB.');
      return;
    }
    const saved = await mutate(async () => {
      const client = requireClient();
      let coverPath: string | null = null;
      if (staff && uploaded instanceof File && uploaded.size > 0 && extension) {
        coverPath = `${staff.id}/${crypto.randomUUID()}.${extension}`;
        const { error } = await client.storage.from('news-covers').upload(coverPath, uploaded, { upsert: false });
        if (error) throw new Error('Unable to upload the cover image.');
      }
      const result = await client.rpc('create_article', {
        p_translations: input.data.translations,
        p_source_url: input.data.sourceUrl,
        p_is_demo: input.data.isDemo,
        p_district: fields.get('district') || null,
        p_category: fields.get('category') || null,
        p_cover_path: coverPath,
      });
      if (result.error && coverPath) await client.storage.from('news-covers').remove([coverPath]);
      return result;
    });
    if (saved) form.reset();
  }

  const visible = articles.filter((article) => (
    (filter === 'all' || article.status === filter) &&
      [article.title, article.summary].some((text) => text.toLowerCase().includes(query.trim().toLowerCase()))
  ));
  const selected = visible.find((article) => article.id === selectedId) ?? visible[0];

  useEffect(() => {
    let active = true;
    setCover(undefined);
    setHistory([]);
    setComments([]);
    setEditing(false);
    if (!selected || !supabase) return;
    const client = supabase;
    const loadCover = async () => {
      const { data } = await client.rpc('article_metadata', { p_article_id: selected.article_id }).maybeSingle();
      const metadata = z.object({ cover_path: z.string().nullable() }).safeParse(data);
      if (!metadata.success || !metadata.data.cover_path) return;
      const url = await client.storage.from('news-covers').createSignedUrl(metadata.data.cover_path, 180);
      if (active) setCover(url.data?.signedUrl);
    };
    const loadHistory = async () => {
      const { data } = await client.from('editorial_events')
        .select('id,action,from_status,to_status,previous_content,created_at')
        .eq('translation_id', selected.id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(25);
      const events = historySchema.array().safeParse(data);
      if (active && events.success) setHistory(events.data);
    };
    void loadCover().catch(() => {});
    void loadHistory().catch(() => {});
    void client.from('editorial_comments').select('id,body').eq('translation_id', selected.id)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(25)
      .then(({ data }) => {
        const notes = z.object({ id: z.number(), body: z.string() }).array().safeParse(data);
        if (active && notes.success) setComments(notes.data);
      });
    return () => { active = false; };
  }, [selected]);

  if (!staff && loading) return <p role="status">Loading newsroom…</p>;
  if (!staff) return <><p role="alert">{loadError}</p><button onClick={() => setRefresh((value) => value + 1)}>Retry</button></>;
  if (staff.role === 'advertiser') {
    return <div className="container"><AdvertisementManager client={requireClient()} admin={false} districts={districts} /></div>;
  }

  const canEdit = ['editor', 'admin', 'super_admin'].includes(staff.role);
  const canManageTaxonomy = staff.role === 'admin' || staff.role === 'super_admin';
  const canAuthor = ['reporter', 'editor', 'admin', 'super_admin'].includes(staff.role);
  const assignedDraft = selected?.status === 'draft' && staff.role === 'translator' && assignments[selected.id] === staff.id;
  const canEditDraft = selected?.status === 'draft' && ((selected.author_id === staff.id && canAuthor) || assignedDraft);

  async function editSelection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const fields = new FormData(event.currentTarget);
    const content = translationInputSchema.safeParse({ language: selected.language, title: fields.get('title'), summary: fields.get('summary'), body: fields.get('body') });
    if (!content.success) {
      setActionError('Enter a valid headline and summary.');
      return;
    }
    if (await mutate(() => requireClient().rpc('edit_draft', {
      p_id: selected.id, p_title: content.data.title, p_summary: content.data.summary, p_body: content.data.body,
    }))) setEditing(false);
  }
  const filters = ['all', 'draft', 'review', 'approved', 'scheduled', 'published', 'rejected', 'archived', 'retracted'] as const;
  const labels = { all: 'All articles', draft: 'Drafts', review: 'Under review', approved: 'Approved', scheduled: 'Scheduled', published: 'Published', rejected: 'Rejected', archived: 'Archived', retracted: 'Retracted' };
  const count = (status: typeof filters[number]) => status === 'all' ? new Set(articles.map(({ article_id }) => article_id)).size
    : articles.filter((article) => article.status === status).length;

  let action: Action | undefined;
  if (canEditDraft) action = 'submit';
  if (selected?.status === 'review' && canEdit && selected.author_id !== staff.id) action = 'approve';
  if (selected?.status === 'approved' && canEdit) action = 'publish';

  async function scheduleArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const localDate = new Date(String(new FormData(event.currentTarget).get('publishAt')));
    if (!Number.isFinite(localDate.getTime()) || localDate.getTime() <= Date.now()) {
      setActionError('Choose a future publication time.');
      return;
    }
    await mutate(() => requireClient().rpc('schedule_article', {
      p_id: selected.id, p_publish_at: localDate.toISOString(),
    }));
  }

  const disposition = canEdit && selected ? selected.status === 'published' ? 'retracted'
    : action === 'approve' ? 'rejected'
      : ['draft', 'approved', 'scheduled', 'rejected', 'retracted'].includes(selected.status) ? 'archived'
        : undefined : undefined;

  async function applyDisposition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !disposition) return;
    const note = z.string().trim().min(1).max(1200).safeParse(new FormData(event.currentTarget).get('note'));
    if (!note.success) {
      setActionError('Enter a reason for this action.');
      return;
    }
    await mutate(() => requireClient().rpc('apply_article_disposition', {
      p_id: selected.id, p_status: disposition, p_note: note.data,
    }));
  }

  async function requestChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const fields = new FormData(event.currentTarget);
    const note = z.string().trim().min(1).max(1200).safeParse(fields.get('note'));
    if (!note.success) {
      setActionError('Enter a reviewer note before returning the draft.');
      return;
    }
    await mutate(() => requireClient().rpc('request_article_changes', { p_id: selected.id, p_note: note.data }));
  }

  return <div className="desk">
    <nav className="sidebar" aria-label="News management">
      <a href="#news-management">News management</a>
      <a href="#news-assistant">AI news assistant</a>
      {canEdit && <><a href="#news-notifications">Notifications</a><a href="#reader-reports">Reader reports</a></>}
      {canManageTaxonomy && <><a href="#taxonomy">Categories and districts</a><a href="#staff">Staff and roles</a><a href="#advertisements">Advertisements</a></>}
      {canAuthor && <a href="#new-draft">Create news</a>}
      {filters.map((status) => <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{labels[status]}</button>)}
    </nav>
    <div className="desk-main">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1>Editorial dashboard</h1><p className="capitalize">{staff.role.replace('_', ' ')}</p></div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <button disabled={busy || loading} onClick={() => void mutate(() => requireClient().rpc('load_demo_content'))}>Load demo stories</button>}
          {canAuthor && <a className="create-link" href="#new-draft">+ Create news</a>}
        </div>
      </div>
      <dl className="stats grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Recent activity">
        {filters.slice(0, 6).map((status) => <div key={status}>
          <dt>{status === 'all' ? 'Total stories' : labels[status] + ' translations'}</dt><dd>{count(status)}</dd>
        </div>)}
      </dl>
      {actionError && <p role="alert">{actionError}</p>}
      {loadError && <p role="alert">{loadError}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="panel" id="news-management" aria-busy={loading}>
          <h2>News management</h2>
          <label>Search recent articles<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <div className="filter-row">{filters.map((status) =>
            <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{labels[status]}</button>
          )}</div>
          {loading && <p role="status">Refreshing articles…</p>}
          {!loading && visible.length === 0 && <p>No articles match these filters.</p>}
          {visible.map((article) => <button className="article-row" key={article.id}
            aria-pressed={selected?.id === article.id} onClick={() => setSelectedId(article.id)}>
            <span lang={article.language}>{article.title}</span>
            <span className="meta">{languageNames[article.language]} · {article.status}{article.is_demo ? ' · Demonstration content' : ''}</span>
          </button>)}
        </section>
        <div className="grid gap-5">
          <section className="panel">
            <h2>Article preview</h2>
            {selected ? <article className="story">
              {cover && <img className="cover" src={cover} alt="" />}
              <p className="meta">{languageNames[selected.language]} · {selected.status}{selected.is_demo ? ' · Demonstration content' : ''}</p>
              {editing && canEditDraft ? <form onSubmit={editSelection}>
                <label>Headline<input name="title" defaultValue={selected.title} lang={selected.language} required maxLength={160} /></label>
                <label>Summary<textarea name="summary" defaultValue={selected.summary} lang={selected.language} required maxLength={1200} /></label>
                <label>Full article<textarea name="body" defaultValue={selected.body ?? ''} lang={selected.language} maxLength={30000} rows={6} /></label>
                <div className="flex flex-wrap gap-2"><button disabled={busy || loading}>Save changes</button>
                  <button type="button" onClick={() => setEditing(false)}>Cancel</button></div>
              </form> : <>
                <h3 lang={selected.language}>{selected.title}</h3>
                <p lang={selected.language}>{selected.summary}</p>
                {selected.body && <details><summary>Full article</summary><p className="article-body" lang={selected.language}>{selected.body}</p></details>}
                {canEditDraft && <button type="button" className="mt-3 mr-3" onClick={() => setEditing(true)}>Edit draft</button>}
              </>}
              <a href={selected.source_url} target="_blank" rel="noreferrer">View source</a>
            </article> : <p>Select an article to preview it.</p>}
          </section>
          {selected && <section className="panel">
            <h2>Publishing workflow</h2>
            <ol className="workflow">{(['draft', 'review', 'approved', 'scheduled', 'published'] as const).map((status) =>
              <li key={status} aria-current={selected.status === status ? 'step' : undefined}>
                {{ draft: 'Draft', review: 'Review', approved: 'Approved', scheduled: 'Scheduled', published: 'Published' }[status]}
              </li>
            )}</ol>
            {action && <button disabled={busy || loading || editing} onClick={() => {
              void mutate(() => assignedDraft && action === 'submit'
                ? requireClient().rpc('submit_assigned_translation', { p_id: selected.id })
                : requireClient().rpc('advance_article', { p_id: selected.id, p_action: action }));
            }}>{{ submit: 'Submit for review', approve: 'Verify and approve', publish: 'Publish now' }[action]}</button>}
            {action === 'publish' && <form onSubmit={scheduleArticle} key={selected.id}>
              <label>Schedule publication (local time)<input type="datetime-local" name="publishAt" required /></label>
              <button disabled={busy || loading}>Schedule publication</button>
            </form>}
            {selected.status === 'scheduled' && selected.scheduled_at && <div className="mt-3">
              <p>Scheduled for <time dateTime={selected.scheduled_at}>{new Date(selected.scheduled_at).toLocaleString()}</time></p>
              {canEdit && <button disabled={busy || loading} onClick={() => {
                void mutate(() => requireClient().rpc('cancel_article_schedule', { p_id: selected.id }));
              }}>Cancel schedule</button>}
            </div>}
            {action === 'approve' && <form onSubmit={requestChanges} key={selected.id}>
              <label>Reviewer note<textarea name="note" required maxLength={1200} rows={3} /></label>
              <button disabled={busy || loading}>Request changes</button>
            </form>}
            {comments.length > 0 && <div className="mt-4">
              <h3>Reviewer notes</h3><ul>{comments.map(({ id, body }) => <li key={id}>{body}</li>)}</ul>
            </div>}
          </section>}
          {selected?.status === 'draft' && canEdit && <section className="panel">
            <h2>Translation assignment</h2>
            <form key={`${selected.id}-${assignments[selected.id] ?? ''}`} onSubmit={(event) => {
              event.preventDefault();
              const translator = new FormData(event.currentTarget).get('translator') || null;
              void mutate(() => requireClient().rpc('assign_translation', { p_id: selected.id, p_translator: translator }));
            }}>
              <label>Translator<select name="translator" defaultValue={assignments[selected.id] ?? ''}>
                <option value="">Unassigned</option>
                {assignees.map(({ user_id, email }) => <option key={user_id} value={user_id}>{email}</option>)}
              </select></label>
              <button disabled={busy || loading}>Save assignment</button>
            </form>
          </section>}
          {selected?.status === 'published' && <PublishedCorrections key={selected.id} client={requireClient()} story={selected}
            staffId={staff.id} editor={canEdit} canPropose={canEdit || (staff.role === 'reporter' && selected.author_id === staff.id)} />}
          {selected && disposition && <section className="panel">
            <h2>{{ retracted: 'Retract article', rejected: 'Reject article', archived: 'Archive article' }[disposition]}</h2>
            <form onSubmit={applyDisposition} key={`${selected.id}-${disposition}`}>
              <label>Editorial reason<textarea name="note" required maxLength={1200} rows={2} /></label>
              <button disabled={busy || loading}>{{ retracted: 'Confirm retraction', rejected: 'Confirm rejection', archived: 'Confirm archive' }[disposition]}</button>
            </form>
          </section>}
          {selected && history.length > 0 && <section className="panel">
            <h2>Editorial history</h2>
            <ol className="grid gap-3">{history.map((entry) => <li key={entry.id}>
              <p>{entry.action === 'status_changed' ? `${entry.from_status} → ${entry.to_status}`
                : entry.action === 'created' ? 'Draft created' : 'Draft edited'}</p>
              <time className="meta" dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
              {entry.previous_content && <details><summary>Previous content</summary>
                <strong>{entry.previous_content.title}</strong><p>{entry.previous_content.summary}</p>{entry.previous_content.body && <p className="article-body">{entry.previous_content.body}</p>}</details>}
            </li>)}</ol>
          </section>}
        </div>
      </div>
      {canAuthor && <form className="panel mt-5" id="new-draft" onSubmit={create}>
        <h2>New draft</h2>
        <p>Add a headline and summary in at least one language.</p>
        <div className="grid gap-4 lg:grid-cols-3">
          {Object.entries(languageNames).map(([code, name]) => <fieldset key={code}>
            <legend lang={code}>{name}</legend>
            <label>Headline<input name={`${code}-title`} lang={code} maxLength={160} /></label>
            <label>Summary<textarea name={`${code}-summary`} lang={code} maxLength={1200} rows={4} /></label>
            <label>Full article<textarea name={`${code}-body`} lang={code} maxLength={30000} rows={5} /></label>
          </fieldset>)}
        </div>
        <label>District<select name="district"><option value="">No district</option>
          {districts.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}
        </select></label>
        <label>Category<select name="category"><option value="">No category</option>
          {categories.map(({ slug, en }) => <option key={slug} value={slug}>{en}</option>)}
        </select></label>
        <label>Cover image<input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <label>Source URL<input name="sourceUrl" type="url" maxLength={2048} required /></label>
        <label className="inline-label"><input name="isDemo" type="checkbox" /> Demonstration content</label>
        <button disabled={busy || loading}>Save draft</button>
      </form>}
      {canManageTaxonomy && <TaxonomyManager categories={categories} districts={districts} disabled={loading || busy}
        save={(collection, item) => mutate(() => requireClient().from(collection).upsert(item))} />}
      {canManageTaxonomy && <StaffManager client={requireClient()} superAdmin={staff.role === 'super_admin'} currentUser={staff.id} />}
      {canManageTaxonomy && <AdvertisementManager client={requireClient()} admin districts={districts} />}
      {canEdit && <NotificationManager client={requireClient()} districts={districts} published={articles.filter(({ status }) => status === 'published')} />}
      {canEdit && <ReaderReports client={requireClient()} openArticle={(id) => {
        setQuery('');
        setFilter('all');
        setSelectedId(id);
      }} />}
      <NewsAssistant client={requireClient()} />
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
