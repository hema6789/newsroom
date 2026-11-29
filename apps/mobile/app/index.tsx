import AsyncStorage from '@react-native-async-storage/async-storage';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator, FlatList, Image, Linking, Pressable, ScrollView, Share, StatusBar,
  StyleSheet, Text, TextInput, useColorScheme, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand, feedItemSchema, feedPageSize, languageNames, languageSchema, publishedFeedUrl, sponsoredSchema, taxonomySchema } from '@jagruthi/shared';
import type { FeedItem, Language, Sponsored, Taxonomy } from '@jagruthi/shared';
import fortArtwork from '../assets/rayalaseema-fort.png';

export default function Home() {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState<Language>();
  const [activeTab, setActiveTab] = useState<'home' | 'explore' | 'saved' | 'alerts' | 'profile'>('home');
  const savedView = activeTab === 'saved';
  const [bookmarkIds, setBookmarkIds] = useState<string[]>([]);
  const [bookmarksWritable, setBookmarksWritable] = useState(false);
  const [bookmarksChanged, setBookmarksChanged] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [search, setSearch] = useState('');
  const [queryText, setQueryText] = useState('');
  const [district, setDistrict] = useState<string>();
  const [locationSkipped, setLocationSkipped] = useState(false);
  const [category, setCategory] = useState<string>();
  const [height, setHeight] = useState(0);
  const dark = useColorScheme() === 'dark';
  const background = dark ? '#221c1e' : '#fffaf4';
  const foreground = dark ? '#fffaf4' : '#272326';

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const entries = new Map(await AsyncStorage.multiGet(['reader-language', 'reader-bookmarks', 'reader-district']));
        if (!active) return;
        const preferred = languageSchema.safeParse(entries.get('reader-language'));
        if (preferred.success) {
          void i18n.changeLanguage(preferred.data);
          setLanguage(preferred.data);
        }
        const homeDistrict = taxonomySchema.shape.slug.safeParse(entries.get('reader-district'));
        if (homeDistrict.success) setDistrict(homeDistrict.data);
        const bookmarks = entries.get('reader-bookmarks');
        if (bookmarks) {
          const raw = JSON.parse(bookmarks);
          const restored = feedItemSchema.shape.id.array().safeParse(raw);
          if (restored.success) setBookmarkIds(restored.data);
          else {
            const legacy = feedItemSchema.pick({ id: true }).array().safeParse(raw);
            if (legacy.success) setBookmarkIds(legacy.data.map(({ id }) => id));
          }
        }
        setBookmarksWritable(true);
      } catch {
        if (active) setStorageError(true);
      } finally {
        if (active) setStorageReady(true);
      }
    };
    void restore();
    return () => { active = false; };
  }, [i18n]);

  useEffect(() => {
    if (!bookmarksChanged || !bookmarksWritable) return;
    void AsyncStorage.setItem('reader-bookmarks', JSON.stringify(bookmarkIds)).catch(() => setStorageError(true));
  }, [bookmarkIds, bookmarksChanged, bookmarksWritable]);

  function toggleBookmark(story: FeedItem) {
    setBookmarkIds((items) => items.includes(story.id) ? items.filter((id) => id !== story.id) : [story.id, ...items]);
    setBookmarksChanged(true);
  }

  useEffect(() => {
    const timer = setTimeout(() => setQueryText(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const origin = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const taxonomy = useQuery({
    queryKey: ['taxonomy', origin],
    queryFn: async ({ signal }) => {
      if (!origin || !key) throw new Error('Missing Supabase configuration');
      const load = async (name: 'districts' | 'categories') => {
        const response = await fetch(`${origin.replace(/\/+$/, '')}/rest/v1/${name}?select=slug,en,te,hi&order=en`, {
          headers: { apikey: key }, signal,
        });
        if (!response.ok) throw new Error('Taxonomy request failed');
        return taxonomySchema.array().parse(await response.json());
      };
      const [districts, categories] = await Promise.all([load('districts'), load('categories')]);
      return { districts, categories };
    },
    enabled: Boolean(language),
  });

  const feed = useInfiniteQuery({
    queryKey: ['news', origin, language, district, category, queryText],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      if (!origin || !key || !language) throw new Error('Missing reader configuration');
      const response = await fetch(publishedFeedUrl(origin, language, { district, category, search: queryText, offset: pageParam }), {
        headers: { apikey: key }, signal,
      });
      if (!response.ok) throw new Error('Feed request failed');
      return feedItemSchema.array().parse(await response.json());
    },
    getNextPageParam: (last, _pages, lastOffset) => last.length === feedPageSize ? lastOffset + feedPageSize : undefined,
    enabled: Boolean(language),
  });
  const sponsored = useQuery({
    queryKey: ['sponsored', origin, language, district],
    queryFn: async ({ signal }) => {
      if (!origin || !key || !language) throw new Error('Missing reader configuration');
      const response = await fetch(`${origin.replace(/\/+$/, '')}/rest/v1/rpc/active_advertisements`, {
        method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_language: language, p_district: district ?? null }), signal,
      });
      if (!response.ok) throw new Error('Advertisement lookup failed');
      return sponsoredSchema.array().parse(await response.json());
    },
    enabled: Boolean(language) && !savedView,
    staleTime: 0,
    refetchInterval: 60000,
    retry: false,
  });
  const saved = useQuery({
    queryKey: ['bookmarks', origin, language, bookmarkIds],
    queryFn: async ({ signal }) => {
      if (!origin || !key || !language) throw new Error('Missing reader configuration');
      const results = new Map<string, FeedItem>();
      for (let index = 0; index < bookmarkIds.length; index += feedPageSize) {
        const ids = bookmarkIds.slice(index, index + feedPageSize);
        const response = await fetch(publishedFeedUrl(origin, language, { ids }), {
          headers: { apikey: key }, signal,
        });
        if (!response.ok) throw new Error('Bookmark lookup failed');
        for (const story of feedItemSchema.array().parse(await response.json())) results.set(story.id, story);
      }
      return bookmarkIds.flatMap((id) => results.get(id) ?? []);
    },
    staleTime: 0,
    enabled: savedView && Boolean(language),
  });
  const stories = Array.from(new Map(feed.data?.pages.flat().map((story) => [story.id, story] as const)).values());

  function refreshFeed() {
    void taxonomy.refetch();
    void feed.refetch();
    void sponsored.refetch();
  }

  function selectDistrict(value?: string) {
    setDistrict(value);
    setLocationSkipped(!value);
    void AsyncStorage.setItem('reader-district', value ?? '').catch(() => setStorageError(true));
  }

  const currentStories = savedView ? saved.data ?? [] : stories;
  const visibleQuery = savedView ? saved : feed;
  const banner = !savedView && !queryText ? sponsored.data?.find(({ placement }) => placement === 'banner') : undefined;
  const advertisements = !savedView && !queryText ? sponsored.data?.filter(({ placement }) => placement === 'in_feed') ?? [] : [];
  const feedEntries = currentStories.flatMap((story, index): (FeedItem | Sponsored)[] => {
    const advertisement = index % 6 === 5 ? advertisements[Math.floor(index / 6)] : undefined;
    return advertisement ? [story, advertisement] : [story];
  });

  return <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
    <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    <View style={styles.header}>
      <View style={styles.headerTop}>
      <View>
        <Text accessibilityRole="header" style={styles.brand}>రాయలసీమ <Text style={{ color: brand.gold }}>జాగృతి</Text></Text>
        <Text style={styles.tagline}>{brand.tagline}</Text>
      </View>
      {language && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/notifications', params: { language, district } })} style={styles.bellButton}>
        <Text style={styles.bellIcon}>♧</Text>
      </Pressable>}
      </View>
      <View style={styles.row}>
        {(Object.keys(languageNames) as Language[]).map((code) =>
          <Pressable key={code} style={[styles.chip, language === code && styles.activeChip]}
            accessibilityRole="button" accessibilityState={{ selected: language === code }}
            disabled={!storageReady}
            onPress={() => {
              if (code === language) return;
              void i18n.changeLanguage(code);
              setLanguage(code);
              void AsyncStorage.setItem('reader-language', code).catch(() => setStorageError(true));
            }}>
            <Text style={styles.chipText}>{languageNames[code]}</Text>
          </Pressable>)}
      </View>
    </View>
    {!language ? <View style={styles.onboarding}>
      <Image source={fortArtwork} style={styles.onboardingImage} resizeMode="cover" />
      <View style={styles.onboardingShade} />
      <View style={styles.onboardingCopy}>
        <Text style={styles.onboardingMark}>రాయలసీమ <Text style={{ color: brand.gold }}>జాగృతి</Text></Text>
        <Text style={styles.onboardingEnglish}>Rayalaseema Jagruthi</Text>
        <Text style={styles.onboardingTagline}>{brand.tagline}</Text>
        <Text style={styles.onboardingPrompt}>{t('select')}</Text>
        <View style={styles.languageGrid}>
          {(Object.keys(languageNames) as Language[]).map((code) =>
            <Pressable key={code} style={styles.languageButton} accessibilityRole="button"
              onPress={() => {
                void i18n.changeLanguage(code);
                setLanguage(code);
                void AsyncStorage.setItem('reader-language', code).catch(() => setStorageError(true));
              }}>
              <Text style={styles.languageButtonText}>{languageNames[code]}</Text>
            </Pressable>)}
        </View>
      </View>
    </View>
      : !district && !locationSkipped ? <LocationOnboarding options={taxonomy.data?.districts ?? []} language={language} onSelect={selectDistrict} onSkip={() => { setLocationSkipped(true); }} />
      : activeTab === 'profile' ? <View style={[styles.profile, { backgroundColor: background }]}>
        <Text style={[styles.profileMark, { color: foreground }]}>రాయలసీమ జాగృతి</Text>
        <Text style={[styles.profileTitle, { color: foreground }]}>{t('profile', 'My profile')}</Text>
        <Text style={{ color: foreground }}>{t('guestProfile', 'You are browsing as a guest.')}</Text>
        <Pressable style={styles.profileButton} onPress={() => setActiveTab('saved')}><Text style={styles.profileButtonText}>{t('saved')}</Text></Pressable>
      </View> : <View style={{ flex: 1 }}>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: foreground }]}>{t(savedView ? 'saved' : 'home')}</Text>
          {!savedView && <Pressable accessibilityRole="button" onPress={refreshFeed}>
            <Text style={[styles.link, { color: foreground }]}>{t('refresh')}</Text>
          </Pressable>}
        </View>
        {storageError && <Text accessibilityLiveRegion="polite" style={[styles.storageNotice, { color: foreground }]}>{t('storageError')}</Text>}
        {!savedView && <>
          {activeTab === 'explore' && <TextInput accessibilityLabel={t('search')} placeholder={language === 'te' ? 'వార్తలను వెతకండి' : t('search')} value={search} onChangeText={setSearch}
            placeholderTextColor={dark ? '#deccd1' : '#675a5b'}
            style={[styles.search, { color: foreground, borderColor: dark ? '#67535b' : '#c7b3b0' }]} maxLength={120} />}
          <View style={styles.locationBar}><Text style={[styles.locationLabel, { color: foreground }]}>⌖ {district ?? 'Rayalaseema'}</Text><Pressable onPress={() => setLocationSkipped(false)}><Text style={styles.changeLocation}>Change</Text></Pressable></View>
          {taxonomy.data?.categories?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shortcutRow}>
            {taxonomy.data.categories.slice(0, 8).map((item, index) => <Pressable key={item.slug} style={[styles.shortcut, category === item.slug && styles.shortcutActive]} onPress={() => setCategory(category === item.slug ? undefined : item.slug)}>
              <Text style={styles.shortcutIcon}>{['🔥', '📍', '🏛️', '🎬', '⚽', '🌾', '🩺', '🛕'][index] ?? '•'}</Text>
              <Text style={styles.shortcutText}>{item[language]}</Text>
            </Pressable>)}
          </ScrollView> : null}
        </>}
        {banner && <SponsoredContent item={banner} foreground={foreground} compact />}
        {!savedView && !queryText && currentStories.length > 0 && <View style={styles.homeSectionHeading}><View style={styles.headingRule} /><Text style={[styles.homeSectionTitle, { color: foreground }]}>{t('homeHighlights', 'ఈరోజు ముఖ్యాంశాలు')}</Text><Text style={[styles.headingLink, { color: dark ? brand.gold : brand.red }]}>{t('seeAll', 'అన్నీ చూడండి →')}</Text></View>}
        <View style={styles.feedViewport} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
          {visibleQuery.isPending ? <View style={styles.center}>
            <ActivityIndicator color={dark ? '#ffdb78' : '#760f23'} />
            <Text accessibilityLiveRegion="polite" style={{ color: foreground }}>{t('loading')}</Text>
          </View> : visibleQuery.isError && !visibleQuery.data ? <View style={styles.center}>
            <Text accessibilityLiveRegion="polite" style={{ color: foreground }}>{t('error')}</Text>
            <Pressable accessibilityRole="button" onPress={() => {
              if (savedView) void saved.refetch();
              else refreshFeed();
            }}>
              <Text style={[styles.link, { color: foreground }]}>{t('retry')}</Text>
            </Pressable>
          </View> : currentStories.length === 0 ? <View style={styles.center}><Text style={{ color: foreground }}>{t(savedView ? 'savedEmpty' : queryText ? 'noMatches' : 'empty')}</Text></View>
            : height > 0 && <FlatList key={savedView ? 'saved' : `${language}-${district}-${category}-${queryText}`}
              pagingEnabled={false} data={feedEntries} keyExtractor={(item) => "placement" in item ? `ad-${item.id}` : item.id}
              onRefresh={savedView ? undefined : refreshFeed} refreshing={!savedView && feed.isRefetching}
              onEndReachedThreshold={0.8} onEndReached={() => {
                if (!savedView && feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
              }}
              renderItem={({ item, index }) => 'placement' in item
                ? <View style={[styles.center, { height }]}><SponsoredContent item={item} foreground={foreground} /></View>
                : <View style={{ height }}>
                  <ScrollView nestedScrollEnabled contentContainerStyle={styles.card}>
                  {index === 0 && <View style={styles.breakingRibbon}><Text style={styles.breakingText}>BREAKING NEWS</Text><Text style={styles.breakingAccent}>///</Text></View>}
                  <StoryCover path={item.cover_path ?? ''} />
                  <View style={styles.storyMeta}><Text style={styles.categoryBadge}>{item.category ?? t('home')}</Text>{item.is_demo && <Text style={[styles.demo, { color: foreground }]}>{t('demo')}</Text>}</View>
                  <Text accessibilityRole="header" style={[styles.title, { color: foreground }]}>{item.title}</Text>
                  <Text style={[styles.summary, { color: foreground }]}>{item.summary}</Text>
                  <Text style={{ color: foreground }}>{new Date(item.published_at).toLocaleString(language)}</Text>
                  <View style={styles.row}>
                    {item.has_body && <Pressable accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/article/[id]', params: { id: item.id } })}>
              <Text style={[styles.link, { color: foreground }]}>▣ {t('readArticle')}</Text>
                    </Pressable>}
                    <Pressable accessibilityRole="button" onPress={() => toggleBookmark(item)}>
                      <Text style={[styles.link, { color: foreground }]}>▱ {t(bookmarkIds.includes(item.id) ? 'removeBookmark' : 'bookmark')}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="link" onPress={() => {
                      if (/^https?:\/\//i.test(item.source_url)) void Linking.openURL(item.source_url).catch(() => {});
                    }}><Text style={[styles.link, { color: foreground }]}>↗ {t('source')}</Text></Pressable>
                    <Pressable accessibilityRole="button" onPress={() => {
                      void Share.share({ message: `${item.is_demo ? t('demo') + '\n' : ''}${item.title}\n${item.source_url}` }).catch(() => {});
                    }}><Text style={[styles.link, { color: foreground }]}>↗ {t('share')}</Text></Pressable>
                  </View>
                </ScrollView>
              </View>} />}
        </View>
        <View style={[styles.tabBar, { borderTopColor: dark ? '#504447' : '#e8d1cc' }]}>
          {([['home', 'home'], ['explore', 'explore'], ['saved', 'saved'], ['alerts', 'notifications'], ['profile', 'profile']] as const).map(([tab, label]) => <Pressable key={tab} accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab }} onPress={() => {
              if (tab === 'alerts') router.push({ pathname: '/notifications', params: { language, district } });
              else setActiveTab(tab);
            }}>
            <Text style={[styles.link, { color: activeTab === tab ? (dark ? brand.gold : brand.red) : foreground }]}>{t(label, label === 'explore' ? 'Explore' : label === 'profile' ? 'Profile' : label === 'notifications' ? 'Alerts' : label === 'saved' ? 'Saved' : 'Home')}</Text>
          </Pressable>)}
        </View>
      </View>}
  </SafeAreaView>;
}

function FilterRow({ label, all, options, language, selected, select, foreground }: {
  label: string; all: string; options: Taxonomy[]; language: Language;
  selected?: string; select: (value?: string) => void; foreground: string;
}) {
  if (options.length === 0) return null;
  return <View style={styles.filters}>
    <Text style={{ color: foreground, fontWeight: '700' }}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>
      {[{ slug: '', name: all }, ...options.map((item) => ({ slug: item.slug, name: item[language] }))].map(({ slug, name }) => {
        const active = (selected ?? '') === slug;
        return <Pressable key={slug} accessibilityRole="button" accessibilityState={{ selected: active }}
          style={[styles.chip, active && styles.activeChip]} onPress={() => { if (!active) select(slug || undefined); }}>
          <Text style={styles.chipText}>{name}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

function LocationOnboarding({ options, language, onSelect, onSkip }: { options: Taxonomy[]; language: Language; onSelect: (value?: string) => void; onSkip: () => void }) {
  return <View style={styles.locationOnboarding}>
    <Text style={styles.locationKicker}>రాయలసీమ జాగృతి</Text>
    <Text style={styles.locationTitle}>{language === 'te' ? 'మీ ప్రాంతాన్ని ఎంచుకోండి' : language === 'hi' ? 'अपना स्थान चुनें' : 'Choose your location'}</Text>
    <Text style={styles.locationSubtitle}>{language === 'te' ? 'మీకు సంబంధించిన వార్తలను ముందుగా చూపిస్తాం' : language === 'hi' ? 'हम आपके क्षेत्र की खबरें पहले दिखाएंगे' : 'We will show local news first'}</Text>
    <View style={styles.locationGrid}>{options.map((item) => <Pressable key={item.slug} style={styles.locationCard} onPress={() => onSelect(item.slug)}>
      <Text style={styles.locationPin}>⌖</Text><Text style={styles.locationName}>{item[language]}</Text>
    </Pressable>)}</View>
    <Pressable style={styles.skipLocation} onPress={onSkip}><Text style={styles.skipLocationText}>{language === 'te' ? 'తర్వాత ఎంచుకుంటాను' : language === 'hi' ? 'बाद में चुनें' : 'Choose later'}</Text></Pressable>
  </View>;
}

function SponsoredContent({ item, foreground, compact = false }: { item: Sponsored; foreground: string; compact?: boolean }) {
  const { t } = useTranslation();
  return <Pressable accessibilityRole="link" style={styles.sponsored}
    onPress={() => void Linking.openURL(item.destination_url).catch(() => {})}>
    <Text style={{ color: foreground, fontWeight: '700' }}>{t('sponsored')}</Text>
    <Text style={{ color: foreground }}>{item.title}</Text>
    {!compact && item.image_url && <Image source={{ uri: item.image_url }} style={styles.cover} resizeMode="cover" />}
  </Pressable>;
}

function StoryCover({ path }: { path: string }) {
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
    const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!origin || !key || !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)) return;
    const controller = new AbortController();
    const load = async () => {
      const response = await fetch(`${origin}/storage/v1/object/sign/news-covers/${path}`, {
        method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 3600 }), signal: controller.signal,
      });
      if (!response.ok) return;
      const { signedURL } = await response.json();
      if (!controller.signal.aborted && typeof signedURL === 'string' && signedURL.startsWith('/object/sign/')) {
        setUri(`${origin}/storage/v1${signedURL}`);
      }
    };
    void load().catch(() => {});
    return () => controller.abort();
  }, [path]);
  return <Image source={uri ? { uri } : fortArtwork} style={styles.cover} resizeMode="cover" accessible={false} />;
}

const styles = StyleSheet.create({
  sponsored: { borderWidth: 1, borderColor: '#b38947', borderRadius: 12, marginHorizontal: 18, padding: 10, gap: 4, backgroundColor: '#fff8e7' },
  profile: { flex: 1, padding: 26, gap: 12, justifyContent: 'center' },
  profileMark: { fontSize: 28, fontWeight: '800' },
  profileTitle: { fontSize: 22, fontWeight: '700' },
  profileButton: { backgroundColor: brand.red, borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 12 },
  profileButtonText: { color: brand.white, fontWeight: '800' },
  locationOnboarding: { flex: 1, backgroundColor: '#fffaf4', padding: 24, paddingTop: 48 },
  locationKicker: { color: brand.red, fontWeight: '900', fontSize: 16, letterSpacing: 0.4 },
  locationTitle: { color: brand.charcoal, fontSize: 29, lineHeight: 38, fontWeight: '900', marginTop: 22 },
  locationSubtitle: { color: '#666666', fontSize: 16, lineHeight: 24, marginTop: 8, marginBottom: 24 },
  locationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  locationCard: { width: '47%', minHeight: 84, borderRadius: 18, backgroundColor: brand.white, borderWidth: 1, borderColor: '#eadbd5', padding: 14, justifyContent: 'center', gap: 5, shadowColor: '#5a1c20', shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  locationPin: { color: brand.red, fontSize: 22 },
  locationName: { color: brand.charcoal, fontSize: 16, fontWeight: '800' },
  skipLocation: { marginTop: 28, alignItems: 'center', padding: 14 },
  skipLocationText: { color: brand.red, fontWeight: '800', textDecorationLine: 'underline' },
  onboarding: { flex: 1, backgroundColor: brand.red },
  onboardingImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  onboardingShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(87, 0, 15, 0.24)' },
  onboardingCopy: { flex: 1, justifyContent: 'flex-end', padding: 26, paddingBottom: 46, gap: 8 },
  onboardingMark: { color: brand.white, fontSize: 34, fontWeight: '800' },
  onboardingEnglish: { color: brand.white, fontSize: 18, fontWeight: '600' },
  onboardingTagline: { color: '#ffe5a2', fontSize: 15, marginBottom: 22 },
  onboardingPrompt: { color: brand.white, fontSize: 21, fontWeight: '800', marginBottom: 5 },
  languageGrid: { flexDirection: 'row', gap: 8 },
  languageButton: { flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: brand.gold, justifyContent: 'center', alignItems: 'center' },
  languageButtonText: { color: brand.charcoal, fontWeight: '800', fontSize: 15 },
  search: { marginHorizontal: 18, marginBottom: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 42 },
  storageNotice: { marginHorizontal: 18, marginBottom: 8 },
  tabBar: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-around' },
  filters: { paddingHorizontal: 18, gap: 3, paddingBottom: 5 },
  filterOptions: { gap: 6, paddingVertical: 2 },
  shortcutRow: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 10, gap: 10, alignItems: 'center', height: 84 },
  shortcut: { width: 74, height: 70, borderRadius: 16, backgroundColor: '#fff1ed', alignItems: 'center', justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: '#f2d4ce' },
  shortcutActive: { backgroundColor: '#ffdb78', borderColor: brand.red },
  shortcutIcon: { fontSize: 24 },
  shortcutText: { color: brand.charcoal, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  cover: { width: '100%', height: 230, borderRadius: 16 },
  header: { backgroundColor: brand.red, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 8 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { color: brand.white, fontSize: 21, fontWeight: '800' },
  headerAction: { color: brand.white, textDecorationLine: 'underline', fontWeight: '600', paddingVertical: 6 },
  bellButton: { width: 38, height: 38, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bellIcon: { color: brand.white, fontSize: 28 },
  locationBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 18, marginBottom: 8, paddingHorizontal: 14, minHeight: 42, borderRadius: 22, backgroundColor: '#f1eee9' },
  locationLabel: { fontWeight: '800', fontSize: 14 },
  changeLocation: { color: brand.red, fontWeight: '800', fontSize: 12 },
  tagline: { color: '#ffe5a2', fontSize: 11 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  chip: { backgroundColor: '#fffaf4', borderRadius: 20, minHeight: 36, paddingHorizontal: 12, justifyContent: 'center' },
  activeChip: { backgroundColor: '#ffdb78' },
  chipText: { color: '#272326', fontWeight: '700' },
  section: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  homeSectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 12 },
  headingRule: { width: 4, height: 25, borderRadius: 3, backgroundColor: brand.red },
  homeSectionTitle: { flex: 1, fontSize: 20, fontWeight: '800' },
  headingLink: { fontSize: 12, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  feedViewport: { flex: 1, minHeight: 0 },
  card: { flexGrow: 1, justifyContent: 'center', margin: 16, padding: 16, borderRadius: 20, backgroundColor: '#ffffff', gap: 14, shadowColor: '#4d1b25', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  storyMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  breakingRibbon: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: brand.red, borderRadius: 5, paddingHorizontal: 12, paddingVertical: 6, marginBottom: -4 },
  breakingText: { color: brand.white, fontSize: 12, fontWeight: '900', fontStyle: 'italic' },
  breakingAccent: { color: brand.gold, fontWeight: '900' },
  categoryBadge: { color: brand.white, backgroundColor: brand.red, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5, fontWeight: '800', overflow: 'hidden' },
  title: { fontSize: 27, lineHeight: 35, fontWeight: '800' },
  summary: { fontSize: 18, lineHeight: 28 },
  demo: { fontWeight: '700' },
  link: { fontWeight: '700', paddingVertical: 10 },
});
