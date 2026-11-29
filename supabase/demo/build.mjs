// Builds demo content: a cover image per story and one SQL file that loads it.
// Usage: node supabase/demo/build.mjs <editor-user-id> <out-dir> <telugu-font.ttf> [data.json] [photos-dir]
// Stories with a "photo" use that JPEG from photos-dir as the cover; the rest get a generated card.
// Then upload <out-dir>/*.jpg to the news-covers bucket under <editor-user-id>/ and run <out-dir>/load.sql.
// Everything is marked is_demo, so supabase/demo/remove.sql takes it all out again.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [editor, outDir, fontPath, dataFile = 'stories.json', photosDir] = process.argv.slice(2);
if (!/^[0-9a-f-]{36}$/.test(editor ?? '') || !outDir || !fontPath) {
  console.error('Usage: node supabase/demo/build.mjs <editor-user-id> <out-dir> <telugu-font.ttf>');
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const adminRequire = createRequire(join(root, 'apps/admin/package.json'));
const React = adminRequire('react');
const { renderToStaticMarkup } = adminRequire('react-dom/server');
const icons = adminRequire('lucide-react');
const { chromium } = createRequire(join(root, 'package.json'))('playwright-core');

const stories = JSON.parse(readFileSync(join(here, dataFile), 'utf8'));
const style = {
  breaking: ['Zap', '#c0280d', 'బ్రేకింగ్ న్యూస్', 'Breaking News'], local: ['MapPin', '#127641', 'స్థానిక వార్తలు', 'Local News'],
  politics: ['Landmark', '#874b25', 'రాజకీయాలు', 'Politics'], 'andhra-pradesh': ['Map', '#cc7300', 'ఆంధ్రప్రదేశ్', 'Andhra Pradesh'],
  telangana: ['Map', '#a22957', 'తెలంగాణ', 'Telangana'], national: ['Flag', '#6553a2', 'జాతీయం', 'National'],
  international: ['Globe', '#346eaf', 'అంతర్జాతీయం', 'International'], cinema: ['Clapperboard', '#725295', 'సినిమా', 'Cinema'],
  sports: ['Trophy', '#285c9c', 'క్రీడలు', 'Sports'], business: ['Briefcase', '#8b5542', 'వ్యాపారం', 'Business'],
  technology: ['Cpu', '#38768a', 'సాంకేతికత', 'Technology'], education: ['GraduationCap', '#aa6810', 'విద్య', 'Education'],
  jobs: ['Users', '#883c87', 'ఉద్యోగాలు', 'Jobs'], agriculture: ['Sprout', '#4e7b24', 'వ్యవసాయం', 'Agriculture'],
  health: ['HeartPulse', '#b23948', 'ఆరోగ్యం', 'Health'], devotional: ['Sunrise', '#8f5b0b', 'భక్తి', 'Devotional'],
  lifestyle: ['Coffee', '#777044', 'జీవనశైలి', 'Lifestyle'], tourism: ['Camera', '#1f7a8c', 'పర్యాటకం', 'Tourism'],
};
const places = {
  kurnool: 'కర్నూలు', nandyal: 'నంద్యాల', anantapur: 'అనంతపురం', 'sri-sathya-sai': 'శ్రీ సత్యసాయి', kadapa: 'కడప',
  annamayya: 'అన్నమయ్య', chittoor: 'చిత్తూరు', tirupati: 'తిరుపతి',
};
const svg = (name, size, extra = {}) => renderToStaticMarkup(React.createElement(icons[name], { size, color: '#fff', strokeWidth: 1.6, ...extra }));
const font = readFileSync(fontPath).toString('base64');

function card(story) {
  const [icon, color, te, en] = style[story.cat];
  const place = story.district ? places[story.district] : 'రాయలసీమ';
  return `<!DOCTYPE html><html><head><style>
  @font-face { font-family: T; src: url(data:font/ttf;base64,${font}); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1280px; height: 720px; overflow: hidden; font-family: T, system-ui, sans-serif; color: #fff;
    background: radial-gradient(circle at 25% 30%, ${color} 0%, ${color}dd 40%, #1b1416 100%); position: relative; }
  .ghost { position: absolute; right: -60px; top: 40px; opacity: .14; }
  .icon { position: absolute; left: 90px; top: 150px; width: 150px; height: 150px; border-radius: 50%; background: rgba(255,255,255,.16);
    display: grid; place-items: center; }
  .te { position: absolute; left: 90px; top: 340px; font-size: 92px; font-weight: 800; line-height: 1.1; }
  .en { position: absolute; left: 96px; top: 470px; font-size: 34px; letter-spacing: 6px; text-transform: uppercase; opacity: .9; font-family: system-ui; font-weight: 600; }
  .place { position: absolute; left: 90px; bottom: 70px; display: flex; align-items: center; gap: 10px; background: rgba(0,0,0,.28);
    padding: 10px 22px 10px 16px; border-radius: 40px; font-size: 34px; font-weight: 700; }
  .brand { position: absolute; right: 60px; bottom: 70px; font-size: 34px; font-weight: 900; }
  .brand span { color: #ffbf00; }
  .play { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 190px; height: 190px; border-radius: 50%;
    background: rgba(0,0,0,.45); border: 6px solid #fff; display: grid; place-items: center; }
  </style></head><body>
  <div class="ghost">${svg(icon, 640, { strokeWidth: 1 })}</div>
  ${story.video ? `<div class="play">${svg('Play', 90, { fill: '#fff' })}</div>` : `<div class="icon">${svg(icon, 84)}</div>
  <div class="te">${te}</div><div class="en">${en}</div>`}
  <div class="place">${svg('MapPin', 34)}${place}</div>
  <div class="brand">రాయలసీమ <span>జాగృతి</span></div>
  </body></html>`;
}

const q = (text) => {
  if (text.includes('$d$')) throw new Error('Unexpected quote marker in text');
  return `$d$${text}$d$`;
};

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const sql = ['-- Demo content generated by supabase/demo/build.mjs. Every row is is_demo = true.', 'begin;',
  "insert into public.categories (slug, en, te, hi) values ('tourism', 'Tourism', 'పర్యాటకం', 'पर्यटन') on conflict (slug) do nothing;"];
const covers = [];

for (const story of stories) {
  const file = `${randomUUID()}.jpg`;
  if (story.photo) {
    if (!photosDir) throw new Error(`Story "${story.en[0]}" needs photos-dir for ${story.photo}`);
    copyFileSync(join(photosDir, story.photo), join(outDir, file));
  } else {
    await page.setContent(card(story));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(outDir, file), type: 'jpeg', quality: 82 });
  }
  const cover = `${editor}/${file}`;
  covers.push(`'${cover}'`);
  const source = story.video ?? 'https://example.com/demo';
  const at = `now() - interval '${story.h} hours'`;
  const rows = ['te', 'en', 'hi'].map((lang) => {
    const [title, summary, more] = story[lang];
    const body = [summary, more, story.credit].filter(Boolean).join('\n\n');
    return `('${lang}', ${q(title)}, ${q(summary)}, ${q(body)})`;
  });
  sql.push(`with a as (
  insert into public.articles (district, category, cover_path, created_at)
  values (${story.district ? `'${story.district}'` : 'null'}, '${story.cat}', '${cover}', ${at}) returning id
)
insert into public.article_translations
  (article_id, author_id, language, title, summary, body, source_url, is_demo, status, verified_by, verified_at, published_at, created_at)
select a.id, null, v.lang::public.news_language, v.title, v.summary, v.body, ${q(source)}, true, 'published', '${editor}', ${at}, ${at}, ${at}
from a, (values ${rows.join(', ')}) as v(lang, title, summary, body);`);
}
await browser.close();

// In-app notifications for the two newest breaking and sports stories, in every language.
sql.push(`insert into public.news_notifications (author_id, translation_id, language, district, title, body, visible_from, push_requested)
select '${editor}', t.id, t.language, null, t.title, t.summary, t.published_at, false
from public.article_translations t join public.articles a on a.id = t.article_id
where t.is_demo and t.status = 'published' and a.category in ('breaking', 'sports', 'devotional') and t.published_at > now() - interval '30 hours'
  and a.cover_path in (${covers.join(', ')});`);

// Thirty days of story views so the Analytics page has a realistic shape.
sql.push(`insert into public.article_daily_views (translation_id, day, views)
select t.id, d::date, greatest(1, round((40 + random() * 160) * case t.language when 'te' then 1.0 when 'en' then 0.45 else 0.3 end
  * case a.category when 'breaking' then 2.2 when 'cinema' then 1.6 when 'devotional' then 1.4 when 'sports' then 1.3 else 1 end
  * (0.5 + random()))::int)
from public.article_translations t join public.articles a on a.id = t.article_id
cross join generate_series((now() at time zone 'Asia/Kolkata')::date - 29, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
where t.is_demo and t.status = 'published' and a.cover_path in (${covers.join(', ')})
  and d::date >= (t.published_at at time zone 'Asia/Kolkata')::date - 2
on conflict (translation_id, day) do update set views = excluded.views;`);
sql.push('commit;');
writeFileSync(join(outDir, 'load.sql'), sql.join('\n\n') + '\n');
console.log(`Rendered ${stories.length} covers and wrote ${join(outDir, 'load.sql')}`);
