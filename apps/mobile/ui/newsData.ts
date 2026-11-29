import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { feedItemSchema, feedPageSize, publishedFeedUrl, sponsoredSchema, taxonomySchema } from '@jagruthi/shared';
import type { Language } from '@jagruthi/shared';
import { publicApi } from '../reader/presentation';

export function useTaxonomy(enabled = true) {
  return useQuery({
    queryKey: ['reader-taxonomy'], enabled,
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      async function load(table: string) {
        const res = await fetch(origin + '/rest/v1/' + table + '?select=slug,en,te,hi&order=en', { headers: { apikey }, signal });
        if (!res.ok) throw new Error('Taxonomy unavailable');
        return taxonomySchema.array().parse(await res.json());
      }
      const [districts, categories] = await Promise.all([load('districts'), load('categories')]);
      return { districts, categories };
    },
  });
}

async function fetchNews(language: Language, filters: Parameters<typeof publishedFeedUrl>[2], signal: AbortSignal, videos = false) {
  const { origin, apikey } = publicApi();
  const url = new URL(publishedFeedUrl(origin, language, filters));
  if (videos) {
    const conditions = ['mp4', 'm3u8', 'webm'].flatMap(ext => ['source_url.ilike.*.' + ext, 'source_url.ilike.*.' + ext + '?*']);
    url.searchParams.set('or', '(' + conditions.join(',') + ')');
  }
  const result = await fetch(url.toString(), { headers: { apikey }, signal });
  if (!result.ok) throw new Error('Published news unavailable');
  return feedItemSchema.array().parse(await result.json());
}

export function useNews(language: Language, filters: { district?: string; category?: string; search?: string }, videos = false, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['news-pages', language, filters, videos], initialPageParam: 0, enabled,
    queryFn: ({ pageParam, signal }) => fetchNews(language, { ...filters, offset: pageParam }, signal, videos),
    getNextPageParam: (last, _pages, offset) => last.length === feedPageSize ? offset + feedPageSize : undefined,
  });
}

export function useSaved(language: Language, ids: string[]) {
  return useQuery({
    queryKey: ['saved-reader-stories', language, ids],
    queryFn: async ({ signal }) => {
      const byId = new Map();
      for (let i = 0; i < ids.length; i += feedPageSize) {
        for (const story of await fetchNews(language, { ids: ids.slice(i, i + feedPageSize) }, signal)) byId.set(story.id, story);
      }
      return feedItemSchema.array().parse(ids.flatMap(id => byId.has(id) ? [byId.get(id)] : []));
    },
  });
}

export function useSponsors(language: Language, district?: string) {
  return useQuery({
    queryKey: ['sponsors', language, district], retry: false, refetchInterval: 60000,
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      const result = await fetch(origin + '/rest/v1/rpc/active_advertisements', {
        method: 'POST', headers: { apikey, 'Content-Type': 'application/json' }, signal,
        body: JSON.stringify({ p_language: language, p_district: district ?? null }),
      });
      if (!result.ok) throw new Error('Ads unavailable');
      return sponsoredSchema.array().parse(await result.json());
    },
  });
}
