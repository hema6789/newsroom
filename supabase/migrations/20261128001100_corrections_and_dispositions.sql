create table public.article_corrections (
  id uuid primary key default gen_random_uuid(),
  translation_id uuid not null references public.article_translations on delete cascade,
  proposed_by uuid references auth.users on delete set null,
  title text not null check (length(btrim(title)) between 1 and 160),
  summary text not null check (length(btrim(summary)) between 1 and 1200),
  body text check (body is null or length(btrim(body)) between 1 and 30000),
  reason text not null check (length(btrim(reason)) between 1 and 1200),
  decision text not null default 'pending' check (decision in ('pending', 'applied', 'rejected')),
  decided_by uuid references auth.users,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((decision = 'pending') = (decided_at is null and decided_by is null)),
  check (decision = 'pending' or (decided_at is not null and decided_by is not null
    and decided_by is distinct from proposed_by))
);
create unique index one_open_correction on public.article_corrections (translation_id) where decision = 'pending';
create index article_corrections_history on public.article_corrections (translation_id, created_at desc);
alter table public.article_corrections enable row level security;
revoke all on public.article_corrections from public, anon, authenticated;
grant select on public.article_corrections to authenticated;
create policy article_corrections_staff_read on public.article_corrections for select to authenticated using (
  exists (
    select 1 from public.article_translations t cross join public.staff s
    where t.id = translation_id and s.user_id = auth.uid()
      and (s.role in ('editor', 'admin', 'super_admin') or t.author_id = s.user_id)
  )
);

create function public.propose_article_correction(
  p_id uuid, p_title text, p_summary text, p_body text, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  story public.article_translations;
  correction_id uuid;
begin
  select * into story from public.article_translations where id = p_id and status = 'published' for update;
  if not found or not exists (
    select 1 from public.staff where user_id = auth.uid()
      and (role in ('editor', 'admin', 'super_admin') or (role = 'reporter' and story.author_id = auth.uid()))
  ) then
    raise exception 'Article unavailable for corrections' using errcode = '42501';
  end if;
  if (story.title, story.summary, story.body) is not distinct from (btrim(p_title), btrim(p_summary), nullif(btrim(p_body), '')) then
    raise exception 'Supply changed content' using errcode = '22023';
  end if;
  insert into public.article_corrections (translation_id, proposed_by, title, summary, body, reason)
    values (p_id, auth.uid(), btrim(p_title), btrim(p_summary), nullif(btrim(p_body), ''), btrim(p_reason))
    returning id into correction_id;
  return correction_id;
end;
$$;
revoke all on function public.propose_article_correction(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.propose_article_correction(uuid, text, text, text, text) to authenticated;

create function public.decide_article_correction(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  proposal public.article_corrections;
begin
  if p_approve is null or not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  select * into proposal from public.article_corrections where id = p_id and decision = 'pending' for update;
  if not found or proposal.proposed_by = auth.uid() then
    raise exception 'A separate editor must review the pending correction' using errcode = '55000';
  end if;
  if p_approve then
    update public.article_translations set title = proposal.title, summary = proposal.summary, body = proposal.body,
      verified_by = auth.uid(), verified_at = now()
    where id = proposal.translation_id and status = 'published' and author_id is distinct from auth.uid();
    if not found then
      raise exception 'Article is unavailable or requires an independent editor' using errcode = '55000';
    end if;
  end if;
  update public.article_corrections set decision = case when p_approve then 'applied' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now() where id = proposal.id;
end;
$$;
revoke all on function public.decide_article_correction(uuid, boolean) from public, anon, authenticated;
grant execute on function public.decide_article_correction(uuid, boolean) to authenticated;

create function public.public_article_corrections(p_id uuid)
returns table (reason text, corrected_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.reason, c.decided_at from public.article_corrections c
  join public.article_translations t on t.id = c.translation_id
  where c.translation_id = p_id and c.decision = 'applied' and t.status = 'published'
  order by c.decided_at desc, c.id
$$;
revoke all on function public.public_article_corrections(uuid) from public, anon, authenticated;
grant execute on function public.public_article_corrections(uuid) to anon, authenticated;

create function public.apply_article_disposition(p_id uuid, p_status public.news_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;
  update public.article_translations
    set status = p_status, published_at = null, scheduled_at = null
    where id = p_id and (
      (p_status = 'retracted' and status = 'published')
      or (p_status = 'rejected' and status = 'review' and author_id is distinct from auth.uid())
      or (p_status = 'archived' and status in ('draft', 'approved', 'scheduled', 'rejected', 'retracted'))
    );
  if not found then
    raise exception 'Disposition unavailable for the current article status' using errcode = '55000';
  end if;
  insert into public.editorial_comments (translation_id, actor_id, body)
    values (p_id, auth.uid(), btrim(p_note));
end;
$$;
revoke all on function public.apply_article_disposition(uuid, public.news_status, text) from public, anon, authenticated;
grant execute on function public.apply_article_disposition(uuid, public.news_status, text) to authenticated;
