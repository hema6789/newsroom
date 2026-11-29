alter table public.article_translations
  add column body text check (body is null or length(btrim(body)) between 1 and 30000);

grant select (body) on public.article_translations to anon;

create or replace view public.published_news with (security_invoker = true) as
select t.id, t.article_id, t.language, t.title, t.summary, t.source_url, t.is_demo, t.published_at,
  m.district, m.category, m.cover_path, t.search_document, t.body, (t.body is not null) as has_body
from public.article_translations t
cross join lateral public.article_metadata(t.article_id) m
where t.status = 'published';

create or replace function public.create_article(p_translations jsonb, p_source_url text, p_is_demo boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  story_id uuid;
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
      and role in ('reporter', 'editor', 'admin', 'super_admin')) then
    raise exception 'Staff author role required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_translations) is distinct from 'array' then
    raise exception 'Translations must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_translations) not between 1 and 3 then
    raise exception 'Supply between one and three translations' using errcode = '22023';
  end if;

  insert into public.articles default values returning id into story_id;
  insert into public.article_translations (article_id, author_id, language, title, summary, body, source_url, is_demo)
    select story_id, auth.uid(), translation.language, btrim(translation.title), btrim(translation.summary),
      nullif(btrim(translation.body), ''), p_source_url, p_is_demo
    from jsonb_to_recordset(p_translations) as translation(language public.news_language, title text, summary text, body text);
  return story_id;
end;
$$;

create function public.edit_draft(p_id uuid, p_title text, p_summary text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('reporter', 'editor', 'admin', 'super_admin')) then
    raise exception 'Staff author role required' using errcode = '42501';
  end if;
  update public.article_translations set title = btrim(p_title), summary = btrim(p_summary), body = nullif(btrim(p_body), '')
    where id = p_id and author_id = auth.uid() and status = 'draft';
  if not found then
    raise exception 'Only your own drafts can be edited' using errcode = '55000';
  end if;
end;
$$;
revoke all on function public.edit_draft(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.edit_draft(uuid, text, text, text) to authenticated;

create or replace function public.record_editorial_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.editorial_events (translation_id, actor_id, action, to_status)
    values (new.id, auth.uid(), 'created', new.status);
  elsif old.status is distinct from new.status then
    insert into public.editorial_events (translation_id, actor_id, action, from_status, to_status)
    values (new.id, auth.uid(), 'status_changed', old.status, new.status);
  elsif (old.title, old.summary, old.body) is distinct from (new.title, new.summary, new.body) then
    insert into public.editorial_events (translation_id, actor_id, action, from_status, to_status, previous_content)
    values (new.id, auth.uid(), 'edited', old.status, new.status,
      jsonb_build_object('title', old.title, 'summary', old.summary, 'body', old.body));
  end if;
  return new;
end;
$$;
