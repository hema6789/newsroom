create table public.reader_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  language public.news_language,
  district text references public.districts on delete set null,
  updated_at timestamptz not null default now()
);

create table public.reader_bookmarks (
  user_id uuid not null references auth.users on delete cascade,
  translation_id uuid not null references public.article_translations on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, translation_id)
);
create index reader_bookmarks_recent on public.reader_bookmarks (user_id, created_at desc, translation_id);
create index reader_bookmarks_translation on public.reader_bookmarks (translation_id);

alter table public.reader_preferences enable row level security;
alter table public.reader_bookmarks enable row level security;
revoke all on public.reader_preferences, public.reader_bookmarks from public, anon, authenticated;
grant select on public.reader_preferences to authenticated;
grant select, insert, delete on public.reader_bookmarks to authenticated;

create policy reader_preferences_owner on public.reader_preferences
for select to authenticated using (user_id = (select auth.uid()));
create policy reader_bookmarks_owner on public.reader_bookmarks
for select to authenticated using (user_id = (select auth.uid()));
create policy reader_bookmarks_save on public.reader_bookmarks
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.article_translations t
    where t.id = translation_id and t.status = 'published'
  )
);
create policy reader_bookmarks_remove on public.reader_bookmarks
for delete to authenticated using (user_id = (select auth.uid()));

create function public.save_reader_preference(p_field text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Sign in to synchronize preferences' using errcode = '42501';
  end if;
  case p_field
    when 'language' then
      insert into public.reader_preferences (user_id, language)
      values (actor, p_value::public.news_language)
      on conflict (user_id) do update set language = excluded.language, updated_at = now();
    when 'district' then
      insert into public.reader_preferences (user_id, district)
      values (actor, p_value)
      on conflict (user_id) do update set district = excluded.district, updated_at = now();
    else
      raise exception 'Invalid reader preference' using errcode = '22023';
  end case;
end;
$$;
revoke all on function public.save_reader_preference(text, text) from public, anon, authenticated;
grant execute on function public.save_reader_preference(text, text) to authenticated;
