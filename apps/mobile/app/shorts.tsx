import AsyncStorage from '@react-native-async-storage/async-storage';
import { feedItemSchema, feedPageSize, languageSchema, publishedFeedUrl, taxonomySchema } from '@jagruthi/shared';
import type { FeedItem, Language } from '@jagruthi/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Modal, Pressable, Share, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderAccount } from '../reader/account';
import { DistrictSelection } from '../reader/ReaderSetup';
import { ArticleCover } from '../reader/presentation';
import { useAppSettings } from '../reader/settings';
import { Icon } from '../ui/visual';

const labels = {
  te: { all: 'మీ కోసం', local: 'స్థానికం', breaking: 'తాజా వార్తలు', back: 'వెనక్కి', choose: 'జిల్లాను ఎంచుకోండి', like: 'నచ్చింది', unlike: 'ఇష్టాన్ని తొలగించండి', next: 'తదుపరి వార్త', previous: 'మునుపటి వార్త' },
  hi: { all: 'आपके लिए', local: 'स्थानीय', breaking: 'ब्रेकिंग', back: 'वापस', choose: 'ज़िला चुनें', like: 'पसंद करें', unlike: 'पसंद हटाएँ', next: 'अगली खबर', previous: 'पिछली खबर' },
  en: { all: 'For you', local: 'Local', breaking: 'Breaking', back: 'Back', choose: 'Choose a district', like: 'Like', unlike: 'Unlike', next: 'Next story', previous: 'Previous story' },
};
type Edition = 'all' | 'local' | 'breaking';
const origin = process.env.EXPO_PUBLIC_SUPABASE_URL;
const apiKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function readFeed(language: Language, filters: Parameters<typeof publishedFeedUrl>[2], signal: AbortSignal) {
  if (!origin || !apiKey) throw new Error('Missing reader configuration');
  const response = await fetch(publishedFeedUrl(origin, language, filters), { headers: { apikey: apiKey }, signal });
  if (!response.ok) throw new Error('Feed is unavailable');
  return feedItemSchema.array().parse(await response.json());
}

function StorySlide({ story, height, number, count, onNext, onPrevious }: {
  story: FeedItem; height: number; number: number; count: number; onNext?: () => void; onPrevious?: () => void;
}) {
  const { allowSharing } = useAppSettings();
  const { t } = useTranslation();
  const account = useReaderAccount();
  const insets = useSafeAreaInsets();
  const language = story.language;
  const copy = labels[language];
  const likeKey = 'reader-liked:' + (account.user?.id ?? 'guest') + ':' + story.id;
  const liked = useQuery({ queryKey: ['reader-like', likeKey], queryFn: async () => (await AsyncStorage.getItem(likeKey)) === '1' });
  const [writing, setWriting] = useState(false);
  const [actionError, setActionError] = useState(false);
  const saved = account.bookmarkIds.includes(story.id);
  async function toggleLike() {
    setWriting(true);
    setActionError(false);
    try {
      if (liked.data) await AsyncStorage.removeItem(likeKey);
      else await AsyncStorage.setItem(likeKey, '1');
      await liked.refetch();
    } catch {
      setActionError(true);
    } finally {
      setWriting(false);
    }
  }
  return <View style={[styles.slide, { height, paddingBottom: Math.max(insets.bottom, 12) }]}>
    <ArticleCover path={story.cover_path} style={styles.backdrop} />
    <View pointerEvents="none" style={styles.shade} />
    <View style={styles.storyBody}>
      <Pressable style={styles.copy} accessibilityRole="button" accessibilityLabel={story.title + '. ' + t('readArticle')}
        onPress={() => router.push({ pathname: '/article/[id]', params: { id: story.id } })}>
        {story.is_demo && <Text style={styles.demo}>{t('demo')}</Text>}
        <Text numberOfLines={4} style={styles.title}>{story.title}</Text>
        <Text numberOfLines={4} style={styles.summary}>{story.summary}</Text>
        <View style={styles.byline}><View style={styles.seal}><Icon name="feather" size={14} color="#ffce3a" /></View>
          <View style={styles.publisher}><Text style={styles.publisherName}>రాయలసీమ జాగృతి</Text>
            <Text style={styles.timestamp}>{new Date(story.published_at).toLocaleDateString(language, { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={liked.data ? copy.unlike : copy.like}
          accessibilityState={{ selected: !!liked.data }} disabled={writing || !liked.isSuccess} style={styles.action} onPress={() => void toggleLike()}>
          <Icon name="heart" size={23} color={liked.data ? '#ff8383' : '#fff'} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t(saved ? 'removeBookmark' : 'bookmark')}
          accessibilityState={{ selected: saved }} style={styles.action} onPress={() => account.toggleBookmark(story.id)}>
          <Icon name="bookmark" size={23} color={saved ? '#ffce3a' : '#fff'} />
        </Pressable>
        {allowSharing && <Pressable accessibilityRole="button" accessibilityLabel={t('share')} style={styles.action}
          onPress={() => { void Share.share({ message: [story.is_demo && t('demo'), story.title, story.source_url].filter(Boolean).join('\n') }).catch(() => setActionError(true)); }}>
          <Icon name="share-2" size={23} color="#fff" />
        </Pressable>}
      </View>
    </View>
    {(actionError || account.storageError) && <Text accessibilityRole="alert" style={styles.timestamp}>{t('storageError')}</Text>}
    <View style={styles.progressRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.previous} disabled={!onPrevious} onPress={onPrevious} style={styles.action}>
        <Icon name="chevron-up" size={20} color={onPrevious ? '#fff' : '#8c8886'} />
      </Pressable>
      <View style={styles.track}><View style={[styles.progress, { width: `${100 * number / count}%` }]} /></View>
      <Text style={styles.counter}>{number} / {count}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.next} disabled={!onNext} onPress={onNext} style={styles.action}>
        <Icon name="chevron-down" size={20} color={onNext ? '#fff' : '#8c8886'} />
      </Pressable>
    </View>
  </View>;
}

export default function Shorts() {
  const params = useLocalSearchParams<{ id?: string; language?: string; district?: string; category?: string }>();
  const account = useReaderAccount();
  const { t } = useTranslation();
  const language = languageSchema.safeParse(params.language).data ?? account.language ?? 'te';
  const [edition, setEdition] = useState<Edition>('all');
  const [showDistricts, setShowDistricts] = useState(false);
  const [height, setHeight] = useState(0);
  const list = useRef<FlatList<FeedItem>>(null);
  const slideIndex = useRef(0);
  const selectedDistrict = account.district ?? taxonomySchema.shape.slug.safeParse(params.district).data;
  const district = edition === 'local' ? selectedDistrict : undefined;
  const category = edition === 'breaking' ? 'breaking' : edition === 'all' ? taxonomySchema.shape.slug.safeParse(params.category).data : undefined;
  const firstId = edition === 'all' ? feedItemSchema.shape.id.safeParse(params.id).data : undefined;
  const insets = useSafeAreaInsets();
  const feed = useInfiniteQuery({
    queryKey: ['short-news', language, district, category, firstId], initialPageParam: 0,
    enabled: account.ready && (edition !== 'local' || !!district),
    queryFn: async ({ signal, pageParam }) => {
      const [page, pinned] = await Promise.all([
        readFeed(language, { district, category, offset: pageParam }, signal),
        pageParam === 0 && firstId ? readFeed(language, { ids: [firstId], district, category }, signal) : Promise.resolve([]),
      ]);
      return { rows: [...pinned, ...page], next: page.length === feedPageSize ? pageParam + page.length : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  const districts = useQuery({
    queryKey: ['short-news-districts'], enabled: showDistricts,
    queryFn: async ({ signal }) => {
      if (!origin || !apiKey) throw new Error('Missing reader configuration');
      const response = await fetch(origin.replace(/\/+$/, '') + '/rest/v1/districts?select=slug,en,te,hi&order=en', { headers: { apikey: apiKey }, signal });
      if (!response.ok) throw new Error('Districts unavailable');
      return taxonomySchema.array().parse(await response.json());
    },
  });
  const rows = Array.from(new Map(feed.data?.pages.flatMap(page => page.rows.map(story => [story.id, story] as const))).values());
  const copy = labels[language];
  const localMissing = edition === 'local' && !district;
  function selectEdition(next: Edition) {
    slideIndex.current = 0;
    setEdition(next);
    if (next === 'local' && !selectedDistrict) setShowDistricts(true);
  }
  return <View style={styles.screen} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
    <StatusBar barStyle="light-content" />
    {!!height && !!rows.length && !localMissing ? <FlatList ref={list} key={[edition, district, category, language, height].join(':')}
      data={rows} pagingEnabled snapToInterval={height} decelerationRate="fast" showsVerticalScrollIndicator={false}
      keyExtractor={story => story.id} getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
      initialScrollIndex={Math.min(slideIndex.current, rows.length - 1)} initialNumToRender={2} windowSize={3}
      onMomentumScrollEnd={event => { slideIndex.current = Math.round(event.nativeEvent.contentOffset.y / height); }}
      onEndReachedThreshold={1.5} onEndReached={() => { if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage(); }}
      renderItem={({ item, index }) => <StorySlide story={item} height={height} number={index + 1} count={rows.length}
        onNext={index < rows.length - 1 ? () => list.current?.scrollToIndex({ index: index + 1 }) : undefined}
        onPrevious={index > 0 ? () => list.current?.scrollToIndex({ index: index - 1 }) : undefined} />} />
      : <View style={styles.empty}>
        {localMissing ? <Pressable accessibilityRole="button" onPress={() => setShowDistricts(true)}><Text style={styles.retry}>{copy.choose}</Text></Pressable>
          : feed.isPending ? <ActivityIndicator accessibilityLabel={t('loading')} color="#ffce3a" />
          : <><Text style={styles.summary}>{t(feed.isError ? 'error' : 'empty')}</Text>
            {feed.isError && <Pressable accessibilityRole="button" onPress={() => void feed.refetch()}><Text style={styles.retry}>{t('retry')}</Text></Pressable>}</>}
      </View>}
    <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.back} style={styles.action}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/')}><Icon name="arrow-left" color="#fff" size={21} /></Pressable>
      {(['all', 'local', 'breaking'] as const).map(key => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: edition === key }}
        style={[styles.tab, edition === key && styles.selectedTab]} onPress={() => selectEdition(key)}><Text style={styles.tabText}>{copy[key]}</Text></Pressable>)}
    </View>
    <Modal visible={showDistricts} onRequestClose={() => setShowDistricts(false)} animationType="slide">
      <SafeAreaView style={{ flex: 1 }}><DistrictSelection language={language} options={districts.data ?? []} selected={selectedDistrict}
        loading={districts.isPending} failed={districts.isError} onRetry={() => void districts.refetch()} onBack={() => setShowDistricts(false)}
        onContinue={slug => { if (slug) account.setDistrict(slug); else selectEdition('all'); setShowDistricts(false); }} /></SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#181513' },
  slide: { justifyContent: 'flex-end', backgroundColor: '#211a16' },
  backdrop: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(12,9,8,0.25)', experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.4), transparent 28%, rgba(0,0,0,0.12) 42%, rgba(0,0,0,0.92) 86%)' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(15,13,12,0.5)' },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: 2, borderColor: 'transparent' },
  selectedTab: { borderColor: '#ffd04c' },
  tabText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  storyBody: { flexDirection: 'row', gap: 6, paddingLeft: 18, paddingRight: 6, alignItems: 'flex-end', backgroundColor: 'rgba(15,13,12,0.66)' },
  copy: { flex: 1, gap: 8, paddingVertical: 14 },
  demo: { color: '#ffdb83', fontWeight: '700', fontSize: 12 },
  title: { color: '#fff', fontSize: 23, fontWeight: '800', lineHeight: 33 },
  summary: { color: '#f6f1ec', fontSize: 15, lineHeight: 23 },
  byline: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 7 },
  seal: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#a60808' },
  publisher: { flex: 1 },
  publisherName: { color: '#fff', fontSize: 13, fontWeight: '700' },
  timestamp: { color: '#efe4d6', fontSize: 11 },
  actions: { paddingBottom: 10, gap: 5 },
  action: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  progressRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 6, backgroundColor: 'rgba(15,13,12,0.8)' },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#77706c', overflow: 'hidden' },
  progress: { height: '100%', backgroundColor: '#ffcf51' },
  counter: { color: '#fff', fontSize: 11, fontVariant: ['tabular-nums'] },
  empty: { padding: 24, alignItems: 'center', justifyContent: 'center', flex: 1, gap: 16 },
  retry: { color: '#ffdb83', padding: 12, fontWeight: '700' },
});
