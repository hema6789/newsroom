-- Lets a signed-in reader permanently delete their own account.
-- Reader preferences, bookmarks and AI quota rows cascade with auth.users.
-- Newsroom staff are refused: their accounts are referenced by editorial
-- records and must be removed by an administrator.
create function public.delete_reader_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Sign in to delete your account' using errcode = '42501';
  end if;
  if exists (select 1 from public.staff where user_id = actor) then
    raise exception 'Newsroom accounts are removed by an administrator' using errcode = '42501';
  end if;
  delete from auth.users where id = actor;
end;
$$;
revoke all on function public.delete_reader_account() from public, anon, authenticated;
grant execute on function public.delete_reader_account() to authenticated;
