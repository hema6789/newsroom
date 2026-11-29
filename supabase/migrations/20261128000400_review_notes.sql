create table public.editorial_comments (
  id bigint generated always as identity primary key,
  translation_id uuid not null references public.article_translations on delete cascade,
  actor_id uuid references auth.users on delete set null,
  body text not null check (length(btrim(body)) between 1 and 1200),
  created_at timestamptz not null default now()
);
create index editorial_comments_timeline on public.editorial_comments (translation_id, created_at desc, id desc);
alter table public.editorial_comments enable row level security;
revoke all on public.editorial_comments from public, anon, authenticated;
grant select on public.editorial_comments to authenticated;

create policy editorial_comments_for_staff on public.editorial_comments for select to authenticated using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or t.author_id = s.user_id)
  )
);

create function public.request_article_changes(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid() and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  update public.article_translations set status = 'draft'
    where id = p_id and status = 'review' and author_id is distinct from auth.uid();
  if not found then
    raise exception 'Only a separate reviewer can return a submitted draft' using errcode = '55000';
  end if;
  insert into public.editorial_comments (translation_id, actor_id, body)
    values (p_id, auth.uid(), btrim(p_note));
end;
$$;
revoke all on function public.request_article_changes(uuid, text) from public, anon, authenticated;
grant execute on function public.request_article_changes(uuid, text) to authenticated;
