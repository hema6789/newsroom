create function public.list_newsroom_staff()
returns table (user_id uuid, email text, role public.staff_role)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('admin', 'super_admin')) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  return query select s.user_id, u.email::text, s.role
    from public.staff s join auth.users u on u.id = s.user_id order by u.email nulls last limit 500;
end;
$$;
revoke all on function public.list_newsroom_staff() from public, anon, authenticated;
grant execute on function public.list_newsroom_staff() to authenticated;

create function public.manage_newsroom_staff(p_email text, p_role public.staff_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role public.staff_role;
  target uuid;
  target_role public.staff_role;
begin
  perform pg_advisory_xact_lock(hashtext('jagruthi_staff_management')::bigint);
  select role into actor_role from public.staff where user_id = actor;
  if actor_role is null or actor_role not in ('admin', 'super_admin') then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  select id into target from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if not found then
    raise exception 'Confirmed account unavailable' using errcode = '55000';
  end if;
  if actor = target then
    raise exception 'Administrators cannot change their own access' using errcode = '42501';
  end if;
  select role into target_role from public.staff where user_id = target;
  if actor_role = 'admin' and (target_role in ('admin', 'super_admin') or p_role in ('admin', 'super_admin')) then
    raise exception 'Super administrator role required' using errcode = '42501';
  end if;
  if p_role is null then
    delete from public.staff where user_id = target;
  else
    insert into public.staff (user_id, role) values (target, p_role)
    on conflict (user_id) do update set role = excluded.role;
  end if;
  return target;
end;
$$;
revoke all on function public.manage_newsroom_staff(text, public.staff_role) from public, anon, authenticated;
grant execute on function public.manage_newsroom_staff(text, public.staff_role) to authenticated;
