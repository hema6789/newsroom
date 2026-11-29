create table public.news_notifications (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users on delete set null,
  translation_id uuid references public.article_translations on delete set null,
  language public.news_language not null,
  district text references public.districts,
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 600),
  visible_from timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index news_notifications_public_idx on public.news_notifications (language, visible_from desc)
where active;
alter table public.news_notifications enable row level security;
revoke all on public.news_notifications from public, anon, authenticated;
grant select on public.news_notifications to authenticated;
create policy news_notifications_staff on public.news_notifications for select to authenticated using (
  exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('editor', 'admin', 'super_admin'))
);

create function public.create_news_notification(
  p_translation_id uuid, p_language public.news_language, p_district text, p_title text, p_body text, p_visible_from timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  if p_translation_id is not null and not exists (
    select 1 from public.article_translations
    where id = p_translation_id and language = p_language and status = 'published'
  ) then
    raise exception 'Choose a published translation in the same language' using errcode = '55000';
  end if;
  insert into public.news_notifications (author_id, translation_id, language, district, title, body, visible_from)
  values (auth.uid(), p_translation_id, p_language, p_district, btrim(p_title), btrim(p_body), p_visible_from)
  returning id into result;
  return result;
end;
$$;
revoke all on function public.create_news_notification(uuid, public.news_language, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.create_news_notification(uuid, public.news_language, text, text, text, timestamptz) to authenticated;

create function public.hide_news_notification(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  update public.news_notifications set active = false where id = p_id;
end;
$$;
revoke all on function public.hide_news_notification(uuid) from public, anon, authenticated;
grant execute on function public.hide_news_notification(uuid) to authenticated;

create function public.active_news_notifications(p_language public.news_language, p_district text)
returns table (id uuid, title text, body text, translation_id uuid, visible_from timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.title, n.body, n.translation_id, n.visible_from from public.news_notifications n
  where n.active and n.language = p_language and n.visible_from <= now()
    and (n.district is null or n.district = p_district)
    and (n.translation_id is null or exists (
      select 1 from public.article_translations t where t.id = n.translation_id and t.status = 'published'
    ))
  order by n.visible_from desc, n.id limit 50
$$;
revoke all on function public.active_news_notifications(public.news_language, text) from public, anon, authenticated;
grant execute on function public.active_news_notifications(public.news_language, text) to anon, authenticated;
