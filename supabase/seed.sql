insert into public.articles (id)
values ('00000000-0000-4000-8000-000000000010')
on conflict (id) do nothing;

insert into public.article_translations (id, article_id, language, title, summary, source_url, is_demo)
values
  ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','te','నమూనా కథనం','ఇది పరీక్ష కోసం రూపొందించిన కథనం. ఇది నిజమైన వార్త కాదు.','https://example.com/',true),
  ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010','en','Demonstration story','This fictional draft is for testing the newsroom.','https://example.com/',true),
  ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000010','hi','नमूना समाचार','यह काल्पनिक मसौदा न्यूज़रूम का परीक्षण करने के लिए है।','https://example.com/',true)
on conflict (id) do nothing;
