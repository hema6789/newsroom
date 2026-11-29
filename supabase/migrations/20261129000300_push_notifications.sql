-- Push notification delivery through the Expo push service.
-- Devices register anonymously (most readers have no account) and are reachable only
-- through the functions below. The send-push Edge Function claims due notifications
-- with the service role, so each notification is pushed at most once.

create table public.push_devices (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  language public.news_language not null,
  district text references public.districts on delete set null,
  platform text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_devices_audience_idx on public.push_devices (language, district, token);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;

create function public.register_push_device(p_token text, p_language public.news_language, p_district text, p_platform text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' then
    raise exception 'Invalid push token' using errcode = '22023';
  end if;
  if p_platform is null or p_platform not in ('android', 'ios') then
    raise exception 'Invalid platform' using errcode = '22023';
  end if;
  if p_district is not null and not exists (select 1 from public.districts where slug = p_district) then
    p_district := null;
  end if;
  insert into public.push_devices (token, language, district, platform)
  values (p_token, p_language, p_district, p_platform)
  on conflict (token) do update set language = excluded.language, district = excluded.district,
    platform = excluded.platform, updated_at = now();
end;
$$;
revoke all on function public.register_push_device(text, public.news_language, text, text) from public, anon, authenticated;
grant execute on function public.register_push_device(text, public.news_language, text, text) to anon, authenticated;

create function public.unregister_push_device(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices where token = p_token
$$;
revoke all on function public.unregister_push_device(text) from public, anon, authenticated;
grant execute on function public.unregister_push_device(text) to anon, authenticated;

alter table public.news_notifications
  add column push_requested boolean not null default false,
  add column push_sent_at timestamptz,
  add column push_recipients integer;

-- Replace the creator so editors can ask for a push alongside the in-app notification.
drop function public.create_news_notification(uuid, public.news_language, text, text, text, timestamptz);
create function public.create_news_notification(
  p_translation_id uuid, p_language public.news_language, p_district text, p_title text, p_body text,
  p_visible_from timestamptz, p_push boolean default false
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
  insert into public.news_notifications (author_id, translation_id, language, district, title, body, visible_from, push_requested)
  values (auth.uid(), p_translation_id, p_language, p_district, btrim(p_title), btrim(p_body), p_visible_from, coalesce(p_push, false))
  returning id into result;
  return result;
end;
$$;
revoke all on function public.create_news_notification(uuid, public.news_language, text, text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.create_news_notification(uuid, public.news_language, text, text, text, timestamptz, boolean) to authenticated;

-- Marks due push notifications as sent and returns them. Sending happens after the claim,
-- so a failure can drop a push but can never send the same one twice.
create function public.claim_due_push_notifications(p_limit integer default 10)
returns table (id uuid, language public.news_language, district text, title text, body text, translation_id uuid)
language sql security definer set search_path = '' as $$
  update public.news_notifications n set push_sent_at = now()
  where n.id in (
    select c.id from public.news_notifications c
    where c.active and c.push_requested and c.push_sent_at is null and c.visible_from <= now()
      and (c.translation_id is null or exists (
        select 1 from public.article_translations t where t.id = c.translation_id and t.status = 'published'
      ))
    order by c.visible_from
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
    for update skip locked
  )
  returning n.id, n.language, n.district, n.title, n.body, n.translation_id
$$;
revoke all on function public.claim_due_push_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_due_push_notifications(integer) to service_role;

create function public.record_push_delivery(p_id uuid, p_recipients integer) returns void
language sql security definer set search_path = '' as $$
  update public.news_notifications set push_recipients = p_recipients where id = p_id
$$;
revoke all on function public.record_push_delivery(uuid, integer) from public, anon, authenticated;
grant execute on function public.record_push_delivery(uuid, integer) to service_role;

grant select, delete on public.push_devices to service_role;
