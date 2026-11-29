create table public.editorial_events (
  id bigint generated always as identity primary key,
  translation_id uuid not null references public.article_translations on delete cascade,
  actor_id uuid references auth.users on delete set null,
  action text not null check (action in ('created', 'edited', 'status_changed')),
  from_status public.news_status,
  to_status public.news_status not null,
  previous_content jsonb,
  created_at timestamptz not null default now()
);

create index editorial_events_timeline on public.editorial_events (translation_id, created_at desc, id desc);
alter table public.editorial_events enable row level security;
revoke all on public.editorial_events from public, anon, authenticated;
grant select on public.editorial_events to authenticated;

create policy editorial_history_for_staff on public.editorial_events for select to authenticated using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or t.author_id = s.user_id)
  )
);

create function public.record_editorial_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.editorial_events (translation_id, actor_id, action, to_status)
    values (new.id, auth.uid(), 'created', new.status);
  elsif old.status is distinct from new.status then
    insert into public.editorial_events (translation_id, actor_id, action, from_status, to_status)
    values (new.id, auth.uid(), 'status_changed', old.status, new.status);
  elsif (old.title, old.summary) is distinct from (new.title, new.summary) then
    insert into public.editorial_events (translation_id, actor_id, action, from_status, to_status, previous_content)
    values (new.id, auth.uid(), 'edited', old.status, new.status,
      jsonb_build_object('title', old.title, 'summary', old.summary));
  end if;
  return new;
end;
$$;
revoke all on function public.record_editorial_event() from public, anon, authenticated;
create trigger record_editorial_event after insert or update on public.article_translations
  for each row execute function public.record_editorial_event();

create function public.edit_draft(p_id uuid, p_title text, p_summary text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('reporter', 'editor', 'admin', 'super_admin')) then
    raise exception 'Staff author role required' using errcode = '42501';
  end if;
  update public.article_translations
    set title = btrim(p_title), summary = btrim(p_summary)
    where id = p_id and author_id = auth.uid() and status = 'draft';
  if not found then
    raise exception 'Only your own drafts can be edited' using errcode = '55000';
  end if;
end;
$$;
revoke all on function public.edit_draft(uuid, text, text) from public, anon, authenticated;
grant execute on function public.edit_draft(uuid, text, text) to authenticated;
