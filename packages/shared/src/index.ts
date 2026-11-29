import { z } from 'zod';
import { editorialActions, editorialStatuses, languages } from '@jagruthi/types';
import type { Language } from '@jagruthi/types';
export type { Action, Language } from '@jagruthi/types';

export const brand = {
  red: '#A60808',
  gold: '#FFBF00',
  charcoal: '#20242B',
  white: '#FFFFFF',
  tagline: 'Voice of the People. Power of Truth.',
} as const;

export const languageSchema = z.enum(languages);
export const languageNames = { te: 'తెలుగు', en: 'English', hi: 'हिन्दी' } as const;
export const actionSchema = z.enum(editorialActions);
export const statusSchema = z.enum(editorialStatuses);
export const sourceUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);

export const translationInputSchema = z.object({
  language: languageSchema,
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1200),
  body: z.string().trim().max(30000).optional(),
});

export const articleInputSchema = z.object({
  translations: translationInputSchema.array().min(1).max(3).refine(
    (items) => new Set(items.map((item) => item.language)).size === items.length,
  ),
  sourceUrl: sourceUrlSchema,
  isDemo: z.boolean().default(false),
});

export const feedItemSchema = z.object({
  id: z.uuid(),
  article_id: z.uuid(),
  language: languageSchema,
  title: z.string(),
  summary: z.string(),
  source_url: sourceUrlSchema,
  is_demo: z.boolean(),
  published_at: z.string(),
  district: z.string().nullable(),
  category: z.string().nullable(),
  cover_path: z.string().nullable(),
  has_body: z.boolean().default(false),
});

export type FeedItem = z.infer<typeof feedItemSchema>;

export const taxonomySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  en: z.string(),
  te: z.string(),
  hi: z.string(),
});

export type Taxonomy = z.infer<typeof taxonomySchema>;

export const publicCorrectionSchema = z.object({ reason: z.string(), corrected_at: z.string() });

export const feedPageSize = 25;

export function publishedFeedUrl(
  origin: string, language: Language, filters: { district?: string; category?: string; search?: string; offset?: number; ids?: string[] } = {},
) {
  const base = origin.replace(/\/+$/, '');
  if (!/^https?:\/\/[\w.-]+(?::\d{1,5})?$/.test(base)) {
    throw new Error('Invalid Supabase origin');
  }
  const query = new URLSearchParams({
    select: 'id,article_id,language,title,summary,source_url,is_demo,published_at,district,category,cover_path,has_body',
    language: `eq.${language}`,
    order: 'published_at.desc,id.asc',
    limit: String(feedPageSize),
    offset: String(z.int().nonnegative().parse(filters.offset ?? 0)),
  });
  for (const field of ['district', 'category'] as const) {
    const value = filters[field];
    if (value) query.set(field, `eq.${taxonomySchema.shape.slug.parse(value)}`);
  }
  if (filters.ids?.length) {
    const ids = z.uuid().array().max(feedPageSize).parse(filters.ids);
    query.set('id', `in.(${ids.join(',')})`);
  }
  const search = filters.search?.trim().slice(0, 120);
  if (search) query.set('search_document', `plfts(simple).${search}`);
  return `${base}/rest/v1/published_news?${query.toString()}`;
}

export const sponsoredSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  destination_url: z.string().regex(/^https:\/\//),
  image_url: z.string().regex(/^https:\/\//).nullable(),
  placement: z.enum(['banner', 'in_feed']),
});
export type Sponsored = z.infer<typeof sponsoredSchema>;

export const notificationSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  translation_id: z.uuid().nullable(),
  visible_from: z.string(),
});
