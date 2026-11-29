create or replace function public.load_demo_content()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  story_id uuid;
  total integer := 0;
  row record;
begin
  if not exists (select 1 from public.staff where user_id = actor and role in ('editor', 'admin', 'super_admin')) then
    raise exception 'Editor role required' using errcode = '42501';
  end if;

  for row in select * from (values
    ('kurnool','local','Water conservation project opens in Kurnool','A fictional demonstration update about a local irrigation project.','కర్నూలులో నీటి సంరక్షణ ప్రాజెక్ట్ ప్రారంభం','స్థానిక నీటి ప్రాజెక్ట్ ప్రజల కోసం ప్రారంభమైంది'),
    ('nandyal','health','Community health camp announced in Nandyal','A fictional demonstration update about a community health camp.','నంద్యాలలో ఆరోగ్య శిబిరం ప్రకటన','नंद्याल में सामुदायिक स्वास्थ्य शिविर की घोषणा'),
    ('anantapur','agriculture','Farmers’ market demonstration opens in Anantapur','A fictional demonstration update about a farmers’ market.','అనంతపురంలో రైతు బజార్ నమూనా ప్రారంభం','अनंतपुर में किसानों का नमूना बाजार शुरू')
  ) as stories(district, category, en_title, en_summary, te_title, hi_title)
  loop
    insert into public.articles (district, category) values (row.district, row.category) returning id into story_id;
    insert into public.article_translations (article_id, author_id, language, title, summary, body, source_url, is_demo, status, verified_by, verified_at, published_at)
    values
      (story_id, actor, 'en', row.en_title, row.en_summary, row.en_summary || ' This is clearly labeled demonstration content for local testing.', 'https://example.com/demo', true, 'published', actor, now(), now()),
      (story_id, actor, 'te', row.te_title, 'ఇది స్థానిక పరీక్ష కోసం రూపొందించిన నమూనా వార్త.', 'ఇది వాస్తవ వార్త కాదు. స్థానిక పరీక్ష కోసం మాత్రమే రూపొందించిన పూర్తి నమూనా కథనం.', 'https://example.com/demo', true, 'published', actor, now(), now()),
      (story_id, actor, 'hi', row.hi_title, 'यह स्थानीय परीक्षण के लिए बनाया गया नमूना समाचार है।', 'यह वास्तविक समाचार नहीं है। यह केवल स्थानीय परीक्षण के लिए बनाया गया नमूना लेख है।', 'https://example.com/demo', true, 'published', actor, now(), now());
    total := total + 3;
  end loop;
  return total;
end;
$$;
revoke all on function public.load_demo_content() from public, anon, authenticated;
grant execute on function public.load_demo_content() to authenticated;
