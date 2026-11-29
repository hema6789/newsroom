alter table public.categories
  add constraint category_slug_format check (slug ~ '^[a-z0-9-]{1,80}$'),
  add constraint category_labels check (
    length(btrim(en)) between 1 and 120 and length(btrim(te)) between 1 and 120
    and length(btrim(hi)) between 1 and 120
  );
alter table public.districts
  add constraint district_slug_format check (slug ~ '^[a-z0-9-]{1,80}$'),
  add constraint district_labels check (
    length(btrim(en)) between 1 and 120 and length(btrim(te)) between 1 and 120
    and length(btrim(hi)) between 1 and 120
  );

create function public.can_manage_taxonomy() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and role in ('admin', 'super_admin'))
$$;
revoke all on function public.can_manage_taxonomy() from public, anon, authenticated;
grant execute on function public.can_manage_taxonomy() to authenticated;

grant insert, update on public.categories, public.districts to authenticated;
create policy category_admin_insert on public.categories for insert to authenticated
  with check (public.can_manage_taxonomy());
create policy category_admin_update on public.categories for update to authenticated
  using (public.can_manage_taxonomy()) with check (public.can_manage_taxonomy());
create policy district_admin_insert on public.districts for insert to authenticated
  with check (public.can_manage_taxonomy());
create policy district_admin_update on public.districts for update to authenticated
  using (public.can_manage_taxonomy()) with check (public.can_manage_taxonomy());
