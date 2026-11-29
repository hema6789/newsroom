-- Removes all demonstration stories (is_demo = true) and what hangs off them.
-- Their cover images stay in storage; delete them from the newsroom's Media Library (filter: Not used yet).
begin;
delete from public.news_notifications
where translation_id in (select id from public.article_translations where is_demo);
delete from public.articles a
where exists (select 1 from public.article_translations t where t.article_id = a.id and t.is_demo)
  and not exists (select 1 from public.article_translations t where t.article_id = a.id and not t.is_demo);
commit;
