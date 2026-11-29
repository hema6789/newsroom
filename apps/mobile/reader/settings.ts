import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Language } from '@jagruthi/shared';
import { publicApi } from './presentation';

/** App-wide settings managed in the newsroom (Settings page). */
export type AppSettings = {
  defaultLanguage: Language;
  allowSharing: boolean;
  showSource: boolean;
  contactEmail?: string;
  privacyUrl?: string;
  termsUrl?: string;
};

const defaults: AppSettings = { defaultLanguage: 'te', allowSharing: true, showSource: true };
const https = (value: unknown) => typeof value === 'string' && value.startsWith('https://') ? value : undefined;

async function rpc(name: string, body: Record<string, unknown>, signal?: AbortSignal) {
  const { origin, apikey } = publicApi();
  const response = await fetch(origin + '/rest/v1/rpc/' + name, {
    method: 'POST', headers: { apikey, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  if (!response.ok) throw new Error('Request failed');
  return response.status === 204 ? null : response.json();
}

export function useAppSettings(): AppSettings {
  const query = useQuery({
    queryKey: ['app-settings'], staleTime: 5 * 60_000, retry: 1,
    queryFn: async ({ signal }) => {
      const raw = await rpc('public_app_settings', {}, signal) as Record<string, unknown> | null;
      if (!raw) return defaults;
      return {
        defaultLanguage: ['te', 'en', 'hi'].includes(String(raw.default_language)) ? raw.default_language as Language : 'te',
        allowSharing: raw.allow_sharing !== false,
        showSource: raw.show_source !== false,
        contactEmail: typeof raw.contact_email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.contact_email) ? raw.contact_email : undefined,
        privacyUrl: https(raw.privacy_url),
        termsUrl: https(raw.terms_url),
      } satisfies AppSettings;
    },
  });
  // Until settings load (or if they cannot), behave as before.
  return query.data ?? defaults;
}

const counted = new Set<string>();

/** Counts one view of a published story per app session, for newsroom analytics. No reader identity is sent. */
export function useRecordView(id?: string) {
  useEffect(() => {
    if (!id || counted.has(id)) return;
    counted.add(id);
    void rpc('record_article_view', { p_id: id }).catch(() => counted.delete(id));
  }, [id]);
}
