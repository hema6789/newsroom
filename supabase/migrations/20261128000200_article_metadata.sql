create table public.districts (
  slug text primary key,
  en text not null,
  te text not null,
  hi text not null
);

create table public.categories (
  slug text primary key,
  en text not null,
  te text not null,
  hi text not null
);

insert into public.districts values
  ('kurnool','Kurnool','కర్నూలు','कर्नूल'),
  ('nandyal','Nandyal','నంద్యాల','नंद्याल'),
  ('anantapur','Anantapur','అనంతపురం','अनंतपुर'),
  ('sri-sathya-sai','Sri Sathya Sai','శ్రీ సత్యసాయి','श्री सत्य साई'),
  ('kadapa','Kadapa','కడప','कडपा'),
  ('annamayya','Annamayya','అన్నమయ్య','अन्नमय्या'),
  ('chittoor','Chittoor','చిత్తూరు','चित्तूर'),
  ('tirupati','Tirupati','తిరుపతి','तिरुपति');

insert into public.categories values
  ('breaking','Breaking News','తాజా వార్తలు','ब्रेकिंग न्यूज़'),
  ('local','Local News','స్థానిక వార్తలు','स्थानीय समाचार'),
  ('politics','Politics','రాజకీయాలు','राजनीति'),
  ('andhra-pradesh','Andhra Pradesh','ఆంధ్రప్రదేశ్','आंध्र प्रदेश'),
  ('telangana','Telangana','తెలంగాణ','तेलंगाना'),
  ('national','National','జాతీయం','राष्ट्रीय'),
  ('international','International','అంతర్జాతీయం','अंतरराष्ट्रीय'),
  ('cinema','Cinema','సినిమా','सिनेमा'),
  ('sports','Sports','క్రీడలు','खेल'),
  ('business','Business','వ్యాపారం','व्यापार'),
  ('technology','Technology','సాంకేతికత','प्रौद्योगिकी'),
  ('education','Education','విద్య','शिक्षा'),
  ('jobs','Jobs','ఉద్యోగాలు','नौकरियाँ'),
  ('agriculture','Agriculture','వ్యవసాయం','कृषि'),
  ('health','Health','ఆరోగ్యం','स्वास्थ्य'),
  ('devotional','Devotional','భక్తి','भक्ति'),
  ('lifestyle','Lifestyle','జీవనశైలి','जीवनशैली');

alter table public.districts enable row level security;
alter table public.categories enable row level security;
revoke all on public.districts, public.categories from public, anon, authenticated;
grant select on public.districts, public.categories to anon, authenticated;
create policy districts_read on public.districts for select to anon, authenticated using (true);
create policy categories_read on public.categories for select to anon, authenticated using (true);

alter table public.articles
  add column district text references public.districts,
  add column category text references public.categories,
  add column cover_path text check (cover_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');

-- A public story projection is populated only from a matching published translation.
create function public.article_metadata(p_article_id uuid)
returns table (district text, category text, cover_path text)
language sql stable security definer set search_path = '' as $$
  select a.district, a.category, a.cover_path
  from public.articles a where a.id = p_article_id and exists (
    select 1 from public.article_translations t where t.article_id = a.id and (
      t.status = 'published' or exists (
        select 1 from public.staff s where s.user_id = auth.uid()
          and (s.role in ('editor', 'admin', 'super_admin') or t.author_id = s.user_id)
      )
    )
  )
$$;
revoke all on function public.article_metadata(uuid) from public;
grant execute on function public.article_metadata(uuid) to anon, authenticated;

create view public.published_news with (security_invoker = true) as
select t.id, t.article_id, t.language, t.title, t.summary, t.source_url, t.is_demo, t.published_at,
  m.district, m.category, m.cover_path
from public.article_translations t
cross join lateral public.article_metadata(t.article_id) m
where t.status = 'published';
revoke all on public.published_news from public, anon, authenticated;
grant select on public.published_news to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-covers', 'news-covers', false, 5242880, array['image/jpeg','image/png','image/webp']);

create policy newsroom_upload_covers on storage.objects for insert to authenticated with check (
  bucket_id = 'news-covers' and (storage.foldername(name))[1] = auth.uid()::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  and exists (select 1 from public.staff where user_id = auth.uid()
    and role in ('reporter', 'editor', 'admin', 'super_admin'))
);

create function public.cover_is_published(p_cover_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.articles a join public.article_translations t on t.article_id = a.id
    where a.cover_path = p_cover_path and t.status = 'published'
  )
$$;
revoke all on function public.cover_is_published(text) from public;
grant execute on function public.cover_is_published(text) to anon, authenticated;

create policy published_covers on storage.objects for select to anon, authenticated
using (bucket_id = 'news-covers' and public.cover_is_published(name));
create policy uploader_reads_own_covers on storage.objects for select to authenticated
using (bucket_id = 'news-covers' and (storage.foldername(name))[1] = auth.uid()::text);
create function public.cover_is_attached(p_cover_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.articles where cover_path = p_cover_path and
      split_part(p_cover_path, '/', 1) = auth.uid()::text
  )
$$;
revoke all on function public.cover_is_attached(text) from public;
grant execute on function public.cover_is_attached(text) to authenticated;

create policy editor_previews_attached_covers on storage.objects for select to authenticated
using (bucket_id = 'news-covers' and exists (
  select 1 from public.staff where user_id = auth.uid() and role in ('editor', 'admin', 'super_admin')
));
create policy uploader_removes_unattached_cover on storage.objects for delete to authenticated
using (bucket_id = 'news-covers' and (storage.foldername(name))[1] = auth.uid()::text
  and not public.cover_is_attached(name));

create function public.create_article(
  p_translations jsonb, p_source_url text, p_is_demo boolean,
  p_district text, p_category text, p_cover_path text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  story_id uuid;
begin
  if p_cover_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'news-covers' and name = p_cover_path
      and (storage.foldername(name))[1] = auth.uid()::text
  ) then
    raise exception 'Cover unavailable' using errcode = '42501';
  end if;
  story_id := public.create_article(p_translations, p_source_url, p_is_demo);
  update public.articles
    set district = p_district, category = p_category, cover_path = p_cover_path
    where id = story_id;
  return story_id;
end;
$$;

revoke all on function public.create_article(jsonb, text, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.create_article(jsonb, text, boolean, text, text, text) to authenticated;
