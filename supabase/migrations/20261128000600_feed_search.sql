alter table public.article_translations add column search_document tsvector generated always as (
  to_tsvector('simple'::regconfig, title || ' ' || summary)
) stored;
create index translations_public_search on public.article_translations
  using gin (search_document) where status = 'published';

grant select (search_document) on public.article_translations to anon;

create or replace view public.published_news with (security_invoker = true) as
select t.id, t.article_id, t.language, t.title, t.summary, t.source_url, t.is_demo, t.published_at,
  m.district, m.category, m.cover_path, t.search_document
from public.article_translations t
cross join lateral public.article_metadata(t.article_id) m
where t.status = 'published';
