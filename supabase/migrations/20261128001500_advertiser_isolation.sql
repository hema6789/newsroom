drop policy newsroom_read on public.article_translations;
create policy newsroom_read on public.article_translations for select to authenticated using (
  exists (select 1 from public.staff where user_id = auth.uid() and
    (role in ('editor', 'admin', 'super_admin') or (role = 'reporter' and author_id = auth.uid())))
);

create or replace function public.advance_article(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role public.staff_role;
  article public.article_translations;
begin
  select role into actor_role from public.staff where user_id = actor;
  if actor_role is null or actor_role not in ('reporter', 'editor', 'admin', 'super_admin') then
    raise exception 'Editorial role required' using errcode = '42501';
  end if;

  select * into article from public.article_translations where id = p_id for update;
  if not found or (actor_role = 'reporter' and article.author_id is distinct from actor) then
    raise exception 'Article unavailable' using errcode = '42501';
  end if;

  if p_action = 'submit' and article.status = 'draft' and article.author_id = actor then
    update public.article_translations set status = 'review' where id = p_id;
  elsif p_action = 'approve' and article.status = 'review'
    and actor_role in ('editor', 'admin', 'super_admin') and article.author_id is distinct from actor then
    update public.article_translations set status = 'approved', verified_by = actor, verified_at = now() where id = p_id;
  elsif p_action = 'publish' and article.status = 'approved'
    and actor_role in ('editor', 'admin', 'super_admin') then
    update public.article_translations set status = 'published', published_at = now() where id = p_id;
  else
    raise exception 'Transition unavailable' using errcode = '55000';
  end if;
end;
$$;

create or replace function public.article_metadata(p_article_id uuid)
returns table (district text, category text, cover_path text)
language sql stable security definer set search_path = '' as $$
  select a.district, a.category, a.cover_path
  from public.articles a where a.id = p_article_id and exists (
    select 1 from public.article_translations t where t.article_id = a.id and (
      t.status = 'published' or exists (
        select 1 from public.staff s where s.user_id = auth.uid()
          and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'reporter' and t.author_id = s.user_id))
      )
    )
  )
$$;

alter policy editorial_history_for_staff on public.editorial_events using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'reporter' and t.author_id = s.user_id))
  )
);
alter policy editorial_comments_for_staff on public.editorial_comments using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'reporter' and t.author_id = s.user_id))
  )
);
alter policy article_corrections_staff_read on public.article_corrections using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'reporter' and t.author_id = s.user_id))
  )
);
