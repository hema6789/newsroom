alter type public.news_status add value if not exists 'rejected';
alter type public.news_status add value if not exists 'archived';
alter type public.news_status add value if not exists 'retracted';
