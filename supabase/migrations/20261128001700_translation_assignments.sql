create table public.translation_assignments (
  translation_id uuid primary key references public.article_translations on delete cascade,
  translator_id uuid not null references public.staff(user_id) on delete cascade,
  assigned_by uuid references auth.users on delete set null,
  assigned_at timestamptz not null default now()
);
create index translation_assignments_by_translator on public.translation_assignments (translator_id);
alter table public.translation_assignments enable row level security;
revoke all on public.translation_assignments from public, anon, authenticated;
grant select on public.translation_assignments to authenticated;
create policy translation_assignment_read on public.translation_assignments for select to authenticated using (
  exists (select 1 from public.staff s where s.user_id = auth.uid()
    and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'translator' and translator_id = s.user_id)))
);

create function public.list_translators()
returns table (user_id uuid, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  return query select s.user_id, u.email::text from public.staff s
    join auth.users u on u.id = s.user_id where s.role = 'translator' and u.email is not null
    order by u.email limit 200;
end;
$$;
revoke all on function public.list_translators() from public, anon, authenticated;
grant execute on function public.list_translators() to authenticated;

create function public.assign_translation(p_id uuid, p_translator uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  perform 1 from public.article_translations where id = p_id and status = 'draft' for update;
  if not found then raise exception 'Only draft translations can be assigned' using errcode = '55000'; end if;
  if p_translator is null then
    delete from public.translation_assignments where translation_id = p_id;
  else
    if not exists (select 1 from public.staff where user_id = p_translator and role = 'translator') then
      raise exception 'Translator unavailable' using errcode = '22023';
    end if;
    insert into public.translation_assignments (translation_id, translator_id, assigned_by)
    values (p_id, p_translator, auth.uid()) on conflict (translation_id) do update
      set translator_id = excluded.translator_id, assigned_by = excluded.assigned_by, assigned_at = now();
  end if;
end;
$$;
revoke all on function public.assign_translation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_translation(uuid, uuid) to authenticated;

create policy assigned_translation_read on public.article_translations for select to authenticated using (
  exists (select 1 from public.translation_assignments a where a.translation_id = id and a.translator_id = auth.uid())
);

create or replace function public.edit_draft(p_id uuid, p_title text, p_summary text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role public.staff_role;
begin
  select role into actor_role from public.staff where user_id = actor;
  if actor_role is null or actor_role not in ('reporter', 'editor', 'translator', 'admin', 'super_admin') then
    raise exception 'Editorial role required' using errcode = '42501';
  end if;
  update public.article_translations set title = btrim(p_title), summary = btrim(p_summary), body = nullif(btrim(p_body), '')
  where id = p_id and status = 'draft' and (
    (actor_role <> 'translator' and author_id = actor)
    or (actor_role = 'translator' and exists (
      select 1 from public.translation_assignments where translation_id = p_id and translator_id = actor
    ))
  );
  if not found then raise exception 'Only your assigned drafts can be edited' using errcode = '55000'; end if;
end;
$$;

create function public.submit_assigned_translation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid() and role = 'translator') then
    raise exception 'Translator role required' using errcode = '42501';
  end if;
  update public.article_translations set status = 'review'
    where id = p_id and status = 'draft' and exists (
      select 1 from public.translation_assignments where translation_id = p_id and translator_id = auth.uid()
    );
  if not found then raise exception 'Assigned draft unavailable' using errcode = '55000'; end if;
end;
$$;
revoke all on function public.submit_assigned_translation(uuid) from public, anon, authenticated;
grant execute on function public.submit_assigned_translation(uuid) to authenticated;

create policy assigned_translation_history on public.editorial_events for select to authenticated using (
  exists (select 1 from public.translation_assignments a where a.translation_id = editorial_events.translation_id
    and a.translator_id = auth.uid())
);
create policy assigned_translation_comments on public.editorial_comments for select to authenticated using (
  exists (select 1 from public.translation_assignments a where a.translation_id = editorial_comments.translation_id
    and a.translator_id = auth.uid())
);

create or replace function public.article_metadata(p_article_id uuid)
returns table (district text, category text, cover_path text)
language sql stable security definer set search_path = '' as $$
  select a.district, a.category, a.cover_path
  from public.articles a where a.id = p_article_id and exists (
    select 1 from public.article_translations t where t.article_id = a.id and (
      t.status = 'published' or exists (
        select 1 from public.staff s where s.user_id = auth.uid()
          and (s.role in ('editor', 'admin', 'super_admin') or (s.role = 'reporter' and t.author_id = s.user_id)
            or (s.role = 'translator' and exists (select 1 from public.translation_assignments q
              where q.translation_id = t.id and q.translator_id = s.user_id)))
      )
    )
  )
$$;

create function public.assigned_cover_preview(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.articles a join public.article_translations t on t.article_id = a.id
    join public.translation_assignments q on q.translation_id = t.id
    join public.staff s on s.user_id = q.translator_id
    where a.cover_path = p_path and s.user_id = auth.uid() and s.role = 'translator'
  )
$$;
revoke all on function public.assigned_cover_preview(text) from public, anon, authenticated;
grant execute on function public.assigned_cover_preview(text) to authenticated;
create policy translator_previews_assigned_cover on storage.objects for select to authenticated
using (bucket_id = 'news-covers' and public.assigned_cover_preview(name));
