create table public.advertisements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.staff(user_id) on delete set null,
  title text not null check (length(btrim(title)) between 1 and 120),
  destination_url text not null check (destination_url ~ '^https://[^[:space:]]+$' and length(destination_url) <= 2048),
  image_url text check (image_url is null or (image_url ~ '^https://[^[:space:]]+$' and length(image_url) <= 2048)),
  language public.news_language not null,
  district text references public.districts,
  placement text not null check (placement in ('banner', 'in_feed')),
  enabled boolean not null default false,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  created_at timestamptz not null default now()
);
create index advertisements_delivery on public.advertisements (language, district, starts_at, ends_at)
  where enabled;
alter table public.advertisements enable row level security;
revoke all on public.advertisements from public, anon, authenticated;
grant select on public.advertisements to authenticated;
create policy advertisements_staff_read on public.advertisements for select to authenticated using (
  exists (select 1 from public.staff s where s.user_id = auth.uid()
    and (s.role in ('admin', 'super_admin') or (s.role = 'advertiser' and owner_id = s.user_id)))
);

create function public.save_advertisement(
  p_id uuid, p_owner_id uuid, p_title text, p_destination_url text, p_image_url text,
  p_language public.news_language, p_district text, p_placement text, p_enabled boolean,
  p_starts_at timestamptz, p_ends_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_role public.staff_role;
  ad_id uuid;
  admin_access boolean;
begin
  select role into actor_role from public.staff where user_id = auth.uid();
  if actor_role is null or actor_role not in ('admin', 'super_admin', 'advertiser') then
    raise exception 'Advertisement role required' using errcode = '42501';
  end if;
  admin_access := actor_role in ('admin', 'super_admin');
  if admin_access and p_owner_id is not null and not exists
    (select 1 from public.staff where user_id = p_owner_id and role = 'advertiser') then
    raise exception 'Choose an advertiser account' using errcode = '22023';
  end if;
  if p_id is null and admin_access then
    insert into public.advertisements (owner_id, title, destination_url, image_url, language, district,
      placement, enabled, starts_at, ends_at)
    values (p_owner_id, btrim(p_title), p_destination_url, p_image_url, p_language, p_district,
      p_placement, p_enabled, p_starts_at, p_ends_at) returning id into ad_id;
  else
    update public.advertisements
    set owner_id = case when admin_access then p_owner_id else owner_id end,
      title = btrim(p_title), destination_url = p_destination_url, image_url = p_image_url,
      language = p_language, district = p_district, placement = p_placement,
      enabled = admin_access and p_enabled, starts_at = p_starts_at, ends_at = p_ends_at
    where id = p_id and (admin_access or owner_id = auth.uid()) returning id into ad_id;
  end if;
  if ad_id is null then raise exception 'Advertisement unavailable' using errcode = '42501'; end if;
  return ad_id;
end;
$$;
revoke all on function public.save_advertisement(uuid, uuid, text, text, text, public.news_language,
  text, text, boolean, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.save_advertisement(uuid, uuid, text, text, text, public.news_language,
  text, text, boolean, timestamptz, timestamptz) to authenticated;

create function public.active_advertisements(p_language public.news_language, p_district text)
returns table (id uuid, title text, destination_url text, image_url text, placement text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.title, a.destination_url, a.image_url, a.placement from public.advertisements a
  where a.enabled and a.language = p_language and a.starts_at <= now() and a.ends_at > now()
    and (a.district is null or a.district = p_district)
  order by a.district nulls last, a.starts_at desc, a.id limit 5
$$;
revoke all on function public.active_advertisements(public.news_language, text) from public, anon, authenticated;
grant execute on function public.active_advertisements(public.news_language, text) to anon, authenticated;
