import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { feedItemSchema, languageSchema, taxonomySchema } from '@jagruthi/shared';
import type { Language } from '@jagruthi/shared';
import { readerClient } from './client';

type ReaderData = { language?: Language; district?: string; bookmarkIds: string[] };
const emptyReader: ReaderData = { bookmarkIds: [] };
const bookmarkSchema = feedItemSchema.shape.id.array();
const legacyBookmarkSchema = feedItemSchema.pick({ id: true }).array();

async function loadGuest(): Promise<ReaderData> {
  const values = new Map(await AsyncStorage.multiGet(['reader-language', 'reader-district', 'reader-bookmarks']));
  const bookmarks = JSON.parse(values.get('reader-bookmarks') || '[]');
  const bookmarkIds = bookmarkSchema.safeParse(bookmarks).data
    ?? legacyBookmarkSchema.safeParse(bookmarks).data?.map(({ id }) => id) ?? [];
  return {
    language: languageSchema.safeParse(values.get('reader-language')).data,
    district: taxonomySchema.shape.slug.safeParse(values.get('reader-district')).data,
    bookmarkIds,
  };
}

async function loadAccount(userId: string): Promise<ReaderData> {
  if (!readerClient) throw new Error('Reader account unavailable');
  const preferences = await readerClient.from('reader_preferences').select('language,district').eq('user_id', userId).maybeSingle();
  if (preferences.error) throw preferences.error;

  const bookmarkIds: string[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = await readerClient.from('reader_bookmarks').select('translation_id')
      .eq('user_id', userId).order('created_at', { ascending: false }).order('translation_id')
      .range(offset, offset + pageSize - 1);
    if (page.error) throw page.error;
    bookmarkIds.push(...bookmarkSchema.parse(page.data.map(({ translation_id }) => translation_id)));
    if (page.data.length < pageSize) break;
  }
  return {
    language: languageSchema.safeParse(preferences.data?.language).data,
    district: taxonomySchema.shape.slug.safeParse(preferences.data?.district).data,
    bookmarkIds: [...new Set(bookmarkIds)],
  };
}

type ReaderAccount = ReaderData & {
  user: Session['user'] | null;
  ready: boolean;
  storageError: boolean;
  reload: () => void;
  setLanguage: (language: Language) => void;
  setDistrict: (district?: string) => void;
  toggleBookmark: (id: string) => void;
};

const Context = createContext<ReaderAccount | null>(null);

export function ReaderAccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(readerClient ? undefined : null);
  const [guest, setGuest] = useState<ReaderData>();
  const guestRef = useRef<ReaderData>(emptyReader);
  const guestWritable = useRef(false);
  const [remote, setRemote] = useState<{ userId: string; data: ReaderData }>();
  const remoteRef = useRef<typeof remote>(undefined);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const pending = useRef(Promise.resolve());
  const authId = session?.user.id;
  const activeId = useRef<string | undefined>(undefined);
  activeId.current = authId;

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    void loadGuest().then((data) => {
      if (!active) return;
      guestRef.current = data;
      guestWritable.current = true;
      setGuest(data);
    }).catch(() => {
      if (!active) return;
      setError(true);
      setGuest(emptyReader);
    });

    const client = readerClient;
    const listener = client?.auth.onAuthStateChange((_event, current) => setSession(current));
    const visibility = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void client?.auth.startAutoRefresh();
        reload();
      } else void client?.auth.stopAutoRefresh();
    });
    return () => {
      active = false;
      listener?.data.subscription.unsubscribe();
      visibility.remove();
      void client?.auth.stopAutoRefresh();
    };
  }, [reload]);

  useEffect(() => {
    if (!authId) return;
    let active = true;
    void pending.current.then(() => loadAccount(authId)).then((data) => {
      if (!active || activeId.current !== authId) return;
      remoteRef.current = { userId: authId, data };
      setRemote(remoteRef.current);
      setError(false);
    }).catch(() => {
      if (!active || activeId.current !== authId) return;
      setError(true);
      if (remoteRef.current?.userId !== authId) {
        remoteRef.current = { userId: authId, data: emptyReader };
        setRemote(remoteRef.current);
      }
    });
    return () => { active = false; };
  }, [authId, revision]);

  function write(
    update: (current: ReaderData) => ReaderData,
    persistGuest: (updated: ReaderData) => Promise<void>,
    persistRemote: (userId: string, updated: ReaderData) => Promise<void>,
  ) {
    const id = activeId.current;
    if (id) {
      if (remoteRef.current?.userId !== id) return;
      const updated = update(remoteRef.current.data);
      remoteRef.current = { userId: id, data: updated };
      setRemote(remoteRef.current);
      pending.current = pending.current.then(async () => {
        if (activeId.current === id) await persistRemote(id, updated);
      }).catch(() => {
        if (activeId.current === id) {
          setError(true);
          reload();
        }
      });
    } else {
      const updated = update(guestRef.current);
      guestRef.current = updated;
      setGuest(updated);
      if (guestWritable.current) {
        pending.current = pending.current.then(() => persistGuest(updated)).catch(() => setError(true));
      }
    }
  }

  function savePreference(field: 'language' | 'district', value?: string) {
    write(
      (current) => ({ ...current, [field]: value }),
      async () => AsyncStorage.setItem(`reader-${field}`, value ?? ''),
      async () => {
        if (!readerClient) return;
        const { error } = await readerClient.rpc('save_reader_preference', { p_field: field, p_value: value ?? null });
        if (error) throw error;
      },
    );
  }

  function toggleBookmark(id: string) {
    if (!feedItemSchema.shape.id.safeParse(id).success) return;
    write(
      (current) => ({
        ...current,
        bookmarkIds: current.bookmarkIds.includes(id) ? current.bookmarkIds.filter((item) => item !== id) : [id, ...current.bookmarkIds],
      }),
      async (updated) => AsyncStorage.setItem('reader-bookmarks', JSON.stringify(updated.bookmarkIds)),
      async (userId, updated) => {
        if (!readerClient) return;
        const result = updated.bookmarkIds.includes(id)
          ? await readerClient.from('reader_bookmarks').insert({ user_id: userId, translation_id: id })
          : await readerClient.from('reader_bookmarks').delete().eq('user_id', userId).eq('translation_id', id);
        if (result.error && result.error.code !== '23505') throw result.error;
      },
    );
  }

  const selected = authId ? remote?.userId === authId ? remote.data : emptyReader : guest ?? emptyReader;
  const state: ReaderAccount = {
    ...selected,
    user: session?.user ?? null,
    ready: Boolean(guest && session !== undefined && (!authId || remote?.userId === authId)),
    storageError: error,
    reload,
    setLanguage: savePreference.bind(null, 'language'),
    setDistrict: savePreference.bind(null, 'district'),
    toggleBookmark,
  };
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useReaderAccount() {
  const account = useContext(Context);
  if (!account) throw new Error('ReaderAccountProvider is required');
  return account;
}
