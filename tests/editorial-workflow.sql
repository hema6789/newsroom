-- Run against a disposable database as its owner. The transaction rolls back.
begin;
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'phase1-reporter@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'phase1-editor@example.invalid')
on conflict (id) do nothing;
insert into public.staff (user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'reporter'),
  ('10000000-0000-4000-8000-000000000002', 'editor');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('test.story_id', public.create_article(
  '[{"language":"en","title":"Demonstration article","summary":"Fictional article for the editorial workflow test."},
    {"language":"te","title":"నమూనా కథనం","summary":"ఇది పరీక్ష కోసం రూపొందించిన కథనం."}]',
  'https://example.com/', true)::text, true);
select set_config('test.article_id', id::text, true)
  from public.article_translations where article_id = current_setting('test.story_id')::uuid and language = 'en';
select public.advance_article(current_setting('test.article_id')::uuid, 'submit');
do $$
begin
  begin
    perform public.advance_article(current_setting('test.article_id')::uuid, 'approve');
    raise exception 'Reporter was able to approve a story';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    update public.article_translations set status = 'published' where id = current_setting('test.article_id')::uuid;
    raise exception 'Direct publication was allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  if exists (select id from public.article_translations where id = current_setting('test.article_id')::uuid) then
    raise exception 'Guest saw a story before publication';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
begin
  begin
    perform public.advance_article(current_setting('test.article_id')::uuid, 'publish');
    raise exception 'Editor published without approval';
  exception when object_not_in_prerequisite_state then null;
  end;
end;
$$;
select public.advance_article(current_setting('test.article_id')::uuid, 'approve');
select public.advance_article(current_setting('test.article_id')::uuid, 'publish');

set local role anon;
do $$
begin
  if not exists (
    select id from public.article_translations
    where id = current_setting('test.article_id')::uuid and language = 'en'
      and status = 'published' and is_demo and published_at is not null
  ) then
    raise exception 'Guest could not read the published demonstration article';
  end if;
  if exists (
    select id from public.article_translations
    where article_id = current_setting('test.story_id')::uuid and language = 'te'
  ) then
    raise exception 'Guest saw an unverified translation of a published story';
  end if;
end;
$$;
rollback;
