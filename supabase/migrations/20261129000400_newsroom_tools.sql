-- Newsroom tools: review comments, media library, view analytics, audit log and app settings.

-- ---------------------------------------------------------------------------
-- Shared access helper: can the current user see this translation in the newsroom?
create function public.staff_can_view_translation(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = p_id and s.user_id = auth.uid() and (
      s.role in ('editor', 'admin', 'super_admin') or t.author_id = s.user_id
      or exists (select 1 from public.translation_assignments a where a.translation_id = t.id and a.translator_id = s.user_id)
    )
  )
$$;
revoke all on function public.staff_can_view_translation(uuid) from public, anon, authenticated;
grant execute on function public.staff_can_view_translation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Review comments: anyone working on a story can discuss it.
create function public.add_editorial_comment(p_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  result bigint;
begin
  if not public.staff_can_view_translation(p_id) then
    raise exception 'Story unavailable' using errcode = '42501';
  end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 1200 then
    raise exception 'Write a comment of up to 1200 characters' using errcode = '22023';
  end if;
  insert into public.editorial_comments (translation_id, actor_id, body)
  values (p_id, auth.uid(), btrim(p_body)) returning id into result;
  return result;
end;
$$;
revoke all on function public.add_editorial_comment(uuid, text) from public, anon, authenticated;
grant execute on function public.add_editorial_comment(uuid, text) to authenticated;

create function public.list_editorial_comments(p_id uuid)
returns table (id bigint, body text, created_at timestamptz, author_email text, author_role public.staff_role)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.staff_can_view_translation(p_id) then
    raise exception 'Story unavailable' using errcode = '42501';
  end if;
  return query select c.id, c.body, c.created_at, u.email::text, s.role
    from public.editorial_comments c
    left join auth.users u on u.id = c.actor_id
    left join public.staff s on s.user_id = c.actor_id
    where c.translation_id = p_id order by c.created_at, c.id limit 200;
end;
$$;
revoke all on function public.list_editorial_comments(uuid) from public, anon, authenticated;
grant execute on function public.list_editorial_comments(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Media library: reporters see their own uploads; editors and admins see everything.
create function public.list_newsroom_media(p_limit integer default 120)
returns table (name text, created_at timestamptz, size bigint, uploader_email text, attached boolean, mine boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  actor_role public.staff_role;
begin
  select role into actor_role from public.staff where user_id = auth.uid();
  if actor_role is null or actor_role not in ('reporter', 'editor', 'admin', 'super_admin') then
    raise exception 'Newsroom access required' using errcode = '42501';
  end if;
  return query
    select o.name, o.created_at, coalesce((o.metadata->>'size')::bigint, 0), u.email::text,
      exists (select 1 from public.articles a where a.cover_path = o.name),
      split_part(o.name, '/', 1) = auth.uid()::text
    from storage.objects o
    left join auth.users u on u.id::text = split_part(o.name, '/', 1)
    where o.bucket_id = 'news-covers'
      and (actor_role in ('editor', 'admin', 'super_admin') or split_part(o.name, '/', 1) = auth.uid()::text)
    order by o.created_at desc
    limit least(greatest(coalesce(p_limit, 120), 1), 500);
end;
$$;
revoke all on function public.list_newsroom_media(integer) from public, anon, authenticated;
grant execute on function public.list_newsroom_media(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Analytics: daily view counts per published translation. No reader identity is stored.
create table public.article_daily_views (
  translation_id uuid not null references public.article_translations on delete cascade,
  day date not null,
  views integer not null default 0,
  primary key (translation_id, day)
);
create index article_daily_views_day_idx on public.article_daily_views (day);
alter table public.article_daily_views enable row level security;
revoke all on public.article_daily_views from public, anon, authenticated;

create function public.record_article_view(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.article_translations where id = p_id and status = 'published') then
    return;
  end if;
  insert into public.article_daily_views (translation_id, day, views)
  values (p_id, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (translation_id, day) do update set views = public.article_daily_views.views + 1;
end;
$$;
revoke all on function public.record_article_view(uuid) from public, anon, authenticated;
grant execute on function public.record_article_view(uuid) to anon, authenticated;

create function public.newsroom_analytics(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  since date := (now() at time zone 'Asia/Kolkata')::date - (days - 1);
begin
  if not exists (select 1 from public.staff where user_id = auth.uid() and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'days', days,
    'total_views', (select coalesce(sum(views), 0) from public.article_daily_views where day >= since),
    'stories_viewed', (select count(distinct translation_id) from public.article_daily_views where day >= since),
    'published', (select count(*) from public.article_translations where status = 'published' and published_at >= since),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'views', coalesce(v.views, 0)) order by d.day), '[]')
      from generate_series(since, since + days - 1, interval '1 day') as d(day)
      left join (select day, sum(views) as views from public.article_daily_views where day >= since group by day) v on v.day = d.day::date),
    'top', (select coalesce(jsonb_agg(row_to_json(x) order by x.views desc), '[]') from (
      select t.id, t.title, t.language, sum(v.views) as views
      from public.article_daily_views v join public.article_translations t on t.id = v.translation_id
      where v.day >= since group by t.id, t.title, t.language order by views desc limit 10) x),
    'by_language', (select coalesce(jsonb_object_agg(language, views), '{}') from (
      select t.language, sum(v.views) as views from public.article_daily_views v
      join public.article_translations t on t.id = v.translation_id where v.day >= since group by t.language) x),
    'by_category', (select coalesce(jsonb_agg(row_to_json(x) order by x.views desc), '[]') from (
      select coalesce(a.category, 'uncategorised') as category, sum(v.views) as views
      from public.article_daily_views v join public.article_translations t on t.id = v.translation_id
      join public.articles a on a.id = t.article_id where v.day >= since group by 1 order by 2 desc limit 8) x)
  );
end;
$$;
revoke all on function public.newsroom_analytics(integer) from public, anon, authenticated;
grant execute on function public.newsroom_analytics(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Audit log: a single trail of newsroom actions, written only by triggers.
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  summary text,
  ip text,
  created_at timestamptz not null default now()
);
create index audit_events_recent_idx on public.audit_events (created_at desc, id desc);
alter table public.audit_events enable row level security;
revoke all on public.audit_events from public, anon, authenticated;

create function public.write_audit_event(p_action text, p_entity text, p_entity_id text, p_summary text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  forwarded text := nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for';
begin
  insert into public.audit_events (actor_id, action, entity, entity_id, summary, ip)
  values (auth.uid(), p_action, p_entity, p_entity_id, left(p_summary, 300), nullif(split_part(coalesce(forwarded, ''), ',', 1), ''));
end;
$$;
revoke all on function public.write_audit_event(text, text, text, text) from public, anon, authenticated;

create function public.audit_editorial_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit_event(
    case when new.action = 'status_changed' then new.to_status::text else new.action end,
    'article', new.translation_id::text,
    (select title from public.article_translations where id = new.translation_id));
  return new;
end;
$$;
create trigger audit_editorial_events after insert on public.editorial_events
for each row execute function public.audit_editorial_event();

create function public.audit_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit_event('comment', 'article', new.translation_id::text, left(new.body, 120));
  return new;
end;
$$;
create trigger audit_editorial_comments after insert on public.editorial_comments
for each row execute function public.audit_comment();

create function public.audit_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := coalesce(new.user_id, old.user_id);
  target_email text := (select email from auth.users where id = target);
begin
  perform public.write_audit_event(
    case tg_op when 'INSERT' then 'staff_added' when 'DELETE' then 'staff_removed' else 'role_changed' end,
    'staff', target::text,
    coalesce(target_email, target::text) || case when tg_op = 'DELETE' then '' else ' → ' || new.role::text end);
  return null;
end;
$$;
create trigger audit_staff_changes after insert or update or delete on public.staff
for each row execute function public.audit_staff();

create function public.audit_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit_event('notification', 'notification', new.id::text, new.title);
  return new;
end;
$$;
create trigger audit_news_notifications after insert on public.news_notifications
for each row execute function public.audit_notification();

create function public.list_audit_events(p_limit integer default 100, p_before bigint default null, p_action text default null)
returns table (id bigint, created_at timestamptz, actor_email text, action text, entity text, entity_id text, summary text, ip text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid() and role in ('admin', 'super_admin')) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  return query select e.id, e.created_at, u.email::text, e.action, e.entity, e.entity_id, e.summary, e.ip
    from public.audit_events e left join auth.users u on u.id = e.actor_id
    where (p_before is null or e.id < p_before) and (p_action is null or e.action = p_action)
    order by e.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
revoke all on function public.list_audit_events(integer, bigint, text) from public, anon, authenticated;
grant execute on function public.list_audit_events(integer, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- App settings: one row, readable by everyone, changed by administrators.
create table public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'Rayalaseema Jagruthi' check (length(btrim(app_name)) between 1 and 60),
  tagline text not null default 'Voice of the People. Power of Truth.' check (length(tagline) <= 120),
  default_language public.news_language not null default 'te',
  contact_email text check (contact_email is null or contact_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  privacy_url text check (privacy_url is null or privacy_url ~ '^https://'),
  terms_url text check (terms_url is null or terms_url ~ '^https://'),
  allow_sharing boolean not null default true,
  show_source boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public, anon, authenticated;

create function public.public_app_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('app_name', app_name, 'tagline', tagline, 'default_language', default_language,
    'contact_email', contact_email, 'privacy_url', privacy_url, 'terms_url', terms_url,
    'allow_sharing', allow_sharing, 'show_source', show_source, 'updated_at', updated_at)
  from public.app_settings where id
$$;
revoke all on function public.public_app_settings() from public, anon, authenticated;
grant execute on function public.public_app_settings() to anon, authenticated;

create function public.update_app_settings(p_settings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid() and role in ('admin', 'super_admin')) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  update public.app_settings set
    app_name = btrim(p_settings->>'app_name'),
    tagline = btrim(coalesce(p_settings->>'tagline', '')),
    default_language = (p_settings->>'default_language')::public.news_language,
    contact_email = nullif(btrim(coalesce(p_settings->>'contact_email', '')), ''),
    privacy_url = nullif(btrim(coalesce(p_settings->>'privacy_url', '')), ''),
    terms_url = nullif(btrim(coalesce(p_settings->>'terms_url', '')), ''),
    allow_sharing = coalesce((p_settings->>'allow_sharing')::boolean, true),
    show_source = coalesce((p_settings->>'show_source')::boolean, true),
    updated_at = now(), updated_by = auth.uid()
  where id;
  perform public.write_audit_event('settings_changed', 'settings', null, 'App settings updated');
end;
$$;
revoke all on function public.update_app_settings(jsonb) from public, anon, authenticated;
grant execute on function public.update_app_settings(jsonb) to authenticated;
