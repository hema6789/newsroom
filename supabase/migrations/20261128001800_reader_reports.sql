create table public.reader_reports (
  id uuid primary key default gen_random_uuid(),
  translation_id uuid not null references public.article_translations,
  issue text not null check (issue in ('incorrect', 'source', 'outdated', 'other')),
  detail text not null check (length(btrim(detail)) between 10 and 500),
  state text not null default 'open' check (state in ('open', 'resolved', 'dismissed')),
  reviewed_by uuid references auth.users,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index reader_reports_newsroom_idx on public.reader_reports (state, created_at desc);
create index reader_reports_throttle_idx on public.reader_reports (translation_id, created_at desc);
alter table public.reader_reports enable row level security;
revoke all on public.reader_reports from public, anon, authenticated;
grant select on public.reader_reports to authenticated;
create policy reader_reports_editor_select on public.reader_reports for select to authenticated using (
  exists (select 1 from public.staff s where s.user_id = auth.uid()
    and s.role in ('editor', 'admin', 'super_admin'))
);

create function public.submit_reader_report(p_id uuid, p_issue text, p_detail text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_issue is null or p_issue not in ('incorrect', 'source', 'outdated', 'other')
    or p_detail is null or length(btrim(p_detail)) not between 10 and 500 then
    raise exception 'Check the report form' using errcode = '22023';
  end if;
  if not exists (select 1 from public.article_translations where id = p_id and status = 'published') then
    raise exception 'Story unavailable' using errcode = '55000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 1221));
  if exists (
    select 1 from public.reader_reports where translation_id = p_id and issue = p_issue
      and detail = btrim(p_detail) and created_at >= statement_timestamp() - interval '1 hour'
  ) then
    return;
  end if;
  if (select count(*) from public.reader_reports where translation_id = p_id
      and created_at >= statement_timestamp() - interval '1 hour') >= 60 then
    raise exception 'Report limit reached' using errcode = '54000';
  end if;
  insert into public.reader_reports (translation_id, issue, detail) values (p_id, p_issue, btrim(p_detail));
end;
$$;
revoke all on function public.submit_reader_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_reader_report(uuid, text, text) to anon, authenticated;

create function public.review_reader_report(p_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid()
    and s.role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  if p_state is null or p_state not in ('resolved', 'dismissed') then
    raise exception 'Invalid report disposition' using errcode = '22023';
  end if;
  update public.reader_reports set state = p_state, reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id and state = 'open';
  if not found then raise exception 'Open report unavailable' using errcode = '55000'; end if;
end;
$$;
revoke all on function public.review_reader_report(uuid, text) from public, anon, authenticated;
grant execute on function public.review_reader_report(uuid, text) to authenticated;
