create type public.staff_role as enum ('reporter', 'editor', 'translator', 'admin', 'super_admin');
create type public.news_status as enum ('draft', 'review', 'approved', 'scheduled', 'published');
create type public.news_language as enum ('te', 'en', 'hi');

create table public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  role public.staff_role not null
);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.articles enable row level security;
revoke all on public.articles from public, anon, authenticated;

create table public.article_translations (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles on delete cascade,
  author_id uuid references auth.users on delete set null,
  language public.news_language not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  summary text not null check (length(btrim(summary)) between 1 and 1200),
  source_url text not null check (source_url ~ '^https?://' and length(source_url) <= 2048),
  is_demo boolean not null default false,
  status public.news_status not null default 'draft',
  created_at timestamptz not null default now(),
  verified_by uuid references auth.users,
  verified_at timestamptz,
  published_at timestamptz,
  unique (article_id, language),
  check (status not in ('approved', 'scheduled', 'published') or
    (verified_by is not null and verified_at is not null and verified_by is distinct from author_id)),
  check ((status = 'published') = (published_at is not null))
);

create index articles_feed on public.article_translations (language, published_at desc, id) where status = 'published';
create index articles_author on public.article_translations (author_id);

alter table public.staff enable row level security;
alter table public.article_translations enable row level security;
revoke all on public.staff, public.article_translations from public, anon, authenticated;
grant select on public.staff to authenticated;
grant select on public.article_translations to authenticated;
grant select (id, article_id, language, title, summary, source_url, is_demo, status, published_at)
  on public.article_translations to anon;

create policy staff_self on public.staff for select to authenticated using (user_id = auth.uid());
create policy published_feed on public.article_translations for select to anon, authenticated using (status = 'published');
create policy newsroom_read on public.article_translations for select to authenticated using (
  exists (select 1 from public.staff where user_id = auth.uid() and
    (role in ('editor', 'admin', 'super_admin') or author_id = auth.uid()))
);

create function public.create_article(p_translations jsonb, p_source_url text, p_is_demo boolean)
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
  insert into public.article_translations (article_id, author_id, language, title, summary, source_url, is_demo)
    select story_id, auth.uid(), translation.language, btrim(translation.title), btrim(translation.summary),
      p_source_url, p_is_demo
    from jsonb_to_recordset(p_translations) as translation(language public.news_language, title text, summary text);
  return story_id;
end;
$$;

create function public.advance_article(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role public.staff_role;
  article public.article_translations;
begin
  select role into actor_role from public.staff where user_id = actor;
  if actor_role is null or actor_role = 'translator' then
    raise exception 'Editorial role required' using errcode = '42501';
  end if;

  select * into article from public.article_translations where id = p_id for update;
  if not found or (actor_role = 'reporter' and article.author_id is distinct from actor) then
    raise exception 'Article unavailable' using errcode = '42501';
  end if;

  if p_action = 'submit' and article.status = 'draft' and article.author_id = actor then
    update public.article_translations set status = 'review' where id = p_id;
  elsif p_action = 'approve' and article.status = 'review'
    and actor_role in ('editor', 'admin', 'super_admin') and article.author_id is distinct from actor then
    update public.article_translations set status = 'approved', verified_by = actor, verified_at = now() where id = p_id;
  elsif p_action = 'publish' and article.status = 'approved'
    and actor_role in ('editor', 'admin', 'super_admin') then
    update public.article_translations set status = 'published', published_at = now() where id = p_id;
  else
    raise exception 'Transition unavailable' using errcode = '55000';
  end if;
end;
$$;

revoke all on function public.create_article(jsonb, text, boolean),
  public.advance_article(uuid, text) from public, anon, authenticated;
grant execute on function public.create_article(jsonb, text, boolean),
  public.advance_article(uuid, text) to authenticated;
