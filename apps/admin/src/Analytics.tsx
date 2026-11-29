import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { languageNames } from '@jagruthi/shared';
import type { Taxonomy } from '@jagruthi/shared';
import { z } from 'zod';

const analyticsSchema = z.object({
  days: z.number(), total_views: z.coerce.number(), stories_viewed: z.coerce.number(), published: z.coerce.number(),
  daily: z.object({ day: z.string(), views: z.coerce.number() }).array(),
  top: z.object({ id: z.string(), title: z.string(), language: z.enum(['te', 'en', 'hi']), views: z.coerce.number() }).array(),
  by_language: z.record(z.string(), z.coerce.number()),
  by_category: z.object({ category: z.string(), views: z.coerce.number() }).array(),
});
type Report = z.infer<typeof analyticsSchema>;

function DailyChart({ daily }: { daily: Report['daily'] }) {
  const width = 720, height = 200, pad = 28;
  const max = Math.max(1, ...daily.map(({ views }) => views));
  const step = (width - pad * 2) / Math.max(1, daily.length - 1);
  const points = daily.map(({ views }, index) => [pad + index * step, height - pad - (views / max) * (height - pad * 2)]);
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `${pad},${height - pad} ${line} ${pad + (daily.length - 1) * step},${height - pad}`;
  const labelEvery = Math.ceil(daily.length / 7);
  return <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img" aria-label="Story views per day">
    <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} stroke="#e8e2df" />
    <text x={pad} y={pad - 10} className="chart-label">{max} views</text>
    <polygon points={area} fill="rgba(166,8,8,.08)" />
    <polyline points={line} fill="none" stroke="#A60808" strokeWidth="2.5" strokeLinejoin="round" />
    {points.map(([x, y], index) => <g key={daily[index].day}>
      <circle cx={x} cy={y} r="3" fill="#A60808"><title>{`${daily[index].day}: ${daily[index].views} views`}</title></circle>
      {index % labelEvery === 0 && <text x={x} y={height - 8} textAnchor="middle" className="chart-label">
        {new Date(daily[index].day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</text>}
    </g>)}
  </svg>;
}

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map(({ value }) => value));
  if (!rows.length) return <p className="meta">No views yet.</p>;
  return <ul className="bars">{rows.map(({ label, value }) => <li key={label}>
    <span>{label}</span><span className="bar"><span style={{ width: `${(value / max) * 100}%` }} /></span><strong>{value}</strong>
  </li>)}</ul>;
}

export function Analytics({ client, categories }: { client: SupabaseClient; categories: Taxonomy[] }) {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void client.rpc('newsroom_analytics', { p_days: days }).then(({ data, error: rpcError }) => {
      if (!active) return;
      const parsed = analyticsSchema.safeParse(data);
      if (rpcError || !parsed.success) setError('Unable to load analytics.');
      else { setReport(parsed.data); setError(''); }
    });
    return () => { active = false; };
  }, [client, days]);
  const categoryName = (slug: string) => categories.find((item) => item.slug === slug)?.en ?? 'Uncategorised';

  return <section>
    <div className="page-head"><div><h1>Analytics</h1><p className="meta">Story views in the mobile app. Views are counted per story and day; no reader is identified.</p></div>
      <select aria-label="Period" className="w-auto" value={days} onChange={(event) => setDays(Number(event.target.value))}>
        <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
      </select></div>
    {error && <p role="alert">{error}</p>}
    {report && <>
      <div className="stats grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="stat stat-all"><span><strong>{report.total_views.toLocaleString()}</strong>Story views</span></div>
        <div className="stat stat-review"><span><strong>{report.stories_viewed}</strong>Stories read</span></div>
        <div className="stat stat-published"><span><strong>{report.published}</strong>Published in period</span></div>
      </div>
      <div className="panel"><h2>Views per day</h2><DailyChart daily={report.daily} /></div>
      <div className="grid items-start gap-5 mt-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="panel"><h2>Most read stories</h2>
          {!report.top.length && <p className="meta">No views yet.</p>}
          <ol className="top-list">{report.top.map((story) => <li key={story.id}>
            <span lang={story.language}>{story.title}</span><span className="meta">{languageNames[story.language]}</span><strong>{story.views}</strong>
          </li>)}</ol>
        </div>
        <div className="grid gap-5">
          <div className="panel"><h2>By language</h2>
            <Bars rows={Object.entries(report.by_language).map(([code, value]) => ({ label: languageNames[code as keyof typeof languageNames] ?? code, value }))} /></div>
          <div className="panel"><h2>By category</h2>
            <Bars rows={report.by_category.map(({ category, views }) => ({ label: categoryName(category), value: views }))} /></div>
        </div>
      </div>
    </>}
  </section>;
}
