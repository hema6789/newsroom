alter table public.article_translations
  add column scheduled_at timestamptz,
  add constraint scheduled_has_due_at check ((status = 'scheduled') = (scheduled_at is not null));
create index translations_publication_queue on public.article_translations (scheduled_at, id)
  where status = 'scheduled';

create function public.schedule_article(p_id uuid, p_publish_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  if p_publish_at is null or not isfinite(p_publish_at) or p_publish_at <= clock_timestamp() then
    raise exception 'Schedule must be in the future' using errcode = '22023';
  end if;
  update public.article_translations
    set status = 'scheduled', scheduled_at = p_publish_at
    where id = p_id and status = 'approved';
  if not found then
    raise exception 'Only approved translations can be scheduled' using errcode = '55000';
  end if;
end;
$$;
revoke all on function public.schedule_article(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.schedule_article(uuid, timestamptz) to authenticated;

create function public.cancel_article_schedule(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  update public.article_translations
    set status = 'approved', scheduled_at = null
    where id = p_id and status = 'scheduled';
  if not found then
    raise exception 'Only scheduled translations can be canceled' using errcode = '55000';
  end if;
end;
$$;
revoke all on function public.cancel_article_schedule(uuid) from public, anon, authenticated;
grant execute on function public.cancel_article_schedule(uuid) to authenticated;

create function public.publish_due_articles() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  changed bigint;
begin
  with due as (
    select id from public.article_translations
    where status = 'scheduled' and scheduled_at <= statement_timestamp()
      and verified_by is not null and verified_at is not null
    order by scheduled_at, id limit 200 for update skip locked
  )
  update public.article_translations t
    set status = 'published', published_at = statement_timestamp(), scheduled_at = null
    from due where t.id = due.id;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.publish_due_articles() from public, anon, authenticated, service_role;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
select cron.schedule('jagruthi-publish-due-news', '* * * * *', 'select public.publish_due_articles()');
