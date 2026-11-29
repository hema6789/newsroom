create table public.ai_request_windows (
  user_id uuid not null references auth.users on delete cascade,
  minute timestamptz not null,
  hits integer not null check (hits between 1 and 8),
  primary key (user_id, minute)
);
alter table public.ai_request_windows enable row level security;
revoke all on public.ai_request_windows from public, anon, authenticated;

create function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if not exists (
    select 1 from public.staff where user_id = actor and role in
      ('reporter', 'editor', 'translator', 'admin', 'super_admin')
  ) then
    raise exception 'Editorial staff access required' using errcode = '42501';
  end if;
  insert into public.ai_request_windows as w (user_id, minute, hits)
    values (actor, date_trunc('minute', statement_timestamp()), 1)
    on conflict (user_id, minute) do update set hits = w.hits + 1 where w.hits < 8;
  return found;
end;
$$;
revoke all on function public.consume_ai_quota() from public, anon, authenticated;
grant execute on function public.consume_ai_quota() to authenticated;

select cron.schedule('jagruthi-prune-ai-quotas', '17 2 * * *',
  $$delete from public.ai_request_windows where minute < now() - interval '1 day'$$);
