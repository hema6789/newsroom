import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const reportSchema = z.object({
  id: z.uuid(), translation_id: z.uuid(), issue: z.string(), detail: z.string(),
  state: z.enum(['open', 'resolved', 'dismissed']), created_at: z.string(),
}).array();

export function ReaderReports({ client, openArticle }: { client: SupabaseClient; openArticle: (id: string) => void }) {
  const [reports, setReports] = useState<z.infer<typeof reportSchema>>([]);
  const [reload, setReload] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void client.from('reader_reports').select('id,translation_id,issue,detail,state,created_at')
      .order('created_at', { ascending: false }).limit(50).then(({ data, error }) => {
        if (!active) return;
        const parsed = reportSchema.safeParse(data);
        if (error || !parsed.success) setFeedback('Unable to load reader reports.');
        else setReports(parsed.data);
        setLoading(false);
      });
    return () => { active = false; };
  }, [client, reload]);

  async function review(id: string, state: 'resolved' | 'dismissed') {
    setBusy(true);
    try {
      const { error } = await client.rpc('review_reader_report', { p_id: id, p_state: state });
      if (error) throw error;
      setReload((version) => version + 1);
      setFeedback('Report updated.');
    } catch {
      setFeedback('Unable to update the report.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel mt-5" id="reader-reports">
    <h2>Reader reports</h2>
    {feedback && <p role="status">{feedback}</p>}
    {loading && <p role="status">Loading reports…</p>}
    {!loading && !reports.length && <p>No reports have been submitted.</p>}
    {reports.map((report) => <article className="story" key={report.id}>
      <h3 className="capitalize">{report.issue} · {report.state}</h3>
      <p>{report.detail}</p>
      <time className="meta" dateTime={report.created_at}>{new Date(report.created_at).toLocaleString()}</time>
      <div className="flex flex-wrap gap-2">
        <a href="#news-management" onClick={() => openArticle(report.translation_id)}>Find article in newsroom</a>
        {report.state === 'open' && <>
          <button disabled={busy} onClick={() => void review(report.id, 'resolved')}>Resolve</button>
          <button disabled={busy} onClick={() => void review(report.id, 'dismissed')}>Dismiss</button>
        </>}
      </div>
    </article>)}
  </section>;
}
