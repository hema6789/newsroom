import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Linking, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FeedItem, Sponsored } from '@jagruthi/shared';
import { useReaderAccount } from '../../reader/account';
import { useReaderAppearance } from '../../reader/appearance';
import { languages } from '../../reader/ReaderSetup';
import { ArticleCover } from '../../reader/presentation';
import { BrandMark, Icon, usePalette } from '../../ui/visual';
import { CategoryPicker, DistrictModal, Empty, SectionTitle } from '../../ui/Controls';
import { labels, tabs, tabIcons } from '../../ui/labels';
import { useNews, useSponsors, useTaxonomy } from '../../ui/newsData';
import { HeroStory, NewsRow } from '../../ui/NewsRow';

const priorities = ['breaking', 'local', 'politics', 'cinema', 'sports'];
const tabPaths = { home: '/home', explore: '/explore', saved: '/saved', videos: '/videos', account: '/account' } as const;

function Advertisement({ item }: { item: Sponsored }) {
  const { t } = useTranslation();
  const p = usePalette();
  return <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(item.destination_url).catch(() => {})}
    style={[s.ad, { borderColor: p.line }]}><Text style={{ color: p.muted }}>{t('sponsored')}</Text><Text style={{ color: p.text }}>{item.title}</Text></Pressable>;
}

export default function Home() {
  const account = useReaderAccount();
  const language = account.language ?? 'te';
  const district = account.district;
  const words = labels[language];
  const p = usePalette();
  const { dataSaver, notifications } = useReaderAppearance();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ category?: string }>();
  const category = params.category && /^[a-z0-9-]+$/.test(params.category) ? params.category : undefined;
  const [sheet, setSheet] = useState<'menu' | 'district'>();
  const list = useRef<FlatList<FeedItem>>(null);
  const taxonomy = useTaxonomy();
  const feed = useNews(language, { district, category });
  const region = useNews(language, { category }, false, Boolean(district));
  const sponsors = useSponsors(language, district);
  const localStories = feed.data?.pages.flat() ?? [];
  // Show the wider edition under its own heading after the district feed is exhausted.
  const showRegional = !!district && feed.isSuccess && !feed.hasNextPage;
  const districtIds = new Set(localStories.map(item => item.id));
  const regionStories = showRegional ? region.data?.pages.flat().filter(item => !districtIds.has(item.id)) ?? [] : [];
  const stories = Array.from(new Map([...localStories, ...regionStories].map(item => [item.id, item])).values());
  const regionalStart = regionStories[0]?.id;
  const categories = taxonomy.data?.categories ?? [];
  const districts = taxonomy.data?.districts ?? [];
  const districtName = districts.find(x => x.slug === district)?.[language] ?? words.regional;
  const shortcuts = [{ slug: 'home', title: words.home }, ...priorities.flatMap(slug => {
    const item = categories.find(entry => entry.slug === slug);
    return item ? [{ slug, title: item[language] }] : [];
  }), { slug: 'more', title: words.more }];
  const banner = sponsors.data?.find(item => item.placement === 'banner');
  const inlineAds = sponsors.data?.filter(item => item.placement === 'in_feed') ?? [];

  useEffect(() => { list.current?.scrollToOffset({ offset: 0, animated: false }); }, [language, district, category]);
  function chooseCategory(slug: string) {
    if (slug === 'more') router.navigate('/explore');
    else router.setParams({ category: slug === 'home' || slug === category ? '' : slug });
  }
  function refresh() {
    void feed.refetch();
    if (district) void region.refetch();
    void taxonomy.refetch();
    void sponsors.refetch();
  }
  function openShorts(id?: string) {
    router.push({ pathname: '/shorts', params: { language, ...(district ? { district } : {}), ...(category ? { category } : {}), ...(id ? { id } : {}) } });
  }
  const teaserStories = stories.slice(1, 5);
  return <SafeAreaView edges={['top','left','right']} style={[s.page, { backgroundColor: '#890608' }]}>
    <StatusBar barStyle="light-content" />
    <FlatList ref={list} style={{ backgroundColor: p.bg }} data={stories} keyExtractor={item => item.id}
      refreshing={feed.isRefetching && !feed.isFetchingNextPage} onRefresh={refresh}
      onEndReachedThreshold={0.65} onEndReached={() => {
        const next = showRegional ? region : feed;
        if (next.hasNextPage && !next.isFetching) void next.fetchNextPage();
      }}
      ListHeaderComponent={<>
        <View style={s.masthead}>
          <Pressable accessibilityRole="button" accessibilityLabel={words.menu} style={s.action} onPress={() => setSheet('menu')}><Icon name="menu" color="#fff" /></Pressable>
          <View style={s.lockup}><BrandMark size={37} /><View style={{ flexShrink: 1 }}>
            <Text accessibilityRole="header" style={s.brand}>రాయలసీమ <Text style={{ color: '#ffcf42' }}>జాగృతి</Text></Text>
            <Text style={s.english}>Rayalaseema Jagruthi</Text>
          </View></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('notifications')} style={s.action}
            onPress={() => router.push({ pathname: '/notifications', params: { language, ...(district ? { district } : {}) } })}><Icon name={notifications ? 'bell' : 'bell-off'} color="#fff" /></Pressable>
        </View>
        <View style={s.controls}>
          <View style={[s.segment, { backgroundColor: p.surface }]}>{languages.map(option => <Pressable key={option.code} accessibilityRole="button"
            accessibilityState={{ selected: language === option.code }} onPress={() => account.setLanguage(option.code)}
            style={[s.language, option.code === language && s.active]}><Text style={[s.controlText, { color: option.code === language ? '#fff' : p.text }]}>{option.name}</Text></Pressable>)}</View>
          <Pressable onPress={() => setSheet('district')} accessibilityLabel={t('districts') + ' · ' + districtName} accessibilityRole="button" style={[s.location, { backgroundColor: p.surface }]}>
            <Icon name="map-pin" size={14} color={p.red} /><Text numberOfLines={1} style={[s.controlText, { flexShrink: 1, color: p.text }]}>{districtName}</Text><Icon name="chevron-down" size={12} color={p.text} />
          </Pressable>
        </View>
        <CategoryPicker items={shortcuts} selected={category ?? 'home'} select={chooseCategory} />
        {account.storageError && <Text accessibilityRole="alert" style={{ paddingHorizontal: 14, color: p.red }}>{t('storageError')}</Text>}
        {taxonomy.isError && <Empty error message="" retry={() => void taxonomy.refetch()} />}
        <SectionTitle title={categories.find(item => item.slug === category)?.[language] ?? words.today} action={words.shorts} onAction={() => openShorts(stories[0]?.id)} />
      </>}
      ListEmptyComponent={<Empty busy={feed.isPending || (showRegional && region.isPending)} error={feed.isError || (showRegional && region.isError)} message={t('empty')} retry={refresh} />}
      ListFooterComponent={showRegional && region.isError && localStories.length ? <Empty error message="" retry={() => void region.refetch()} /> : undefined}
      renderItem={({ item, index }) => {
        const locality = districts.find(d => d.slug === item.district)?.[language];
        const topic = categories.find(c => c.slug === item.category)?.[language];
        const ad = index % 6 === 5 ? inlineAds[Math.floor(index / 6)] : undefined;
        return <>
          {item.id === regionalStart && <SectionTitle title={words.regionNews} />}
          {index === 0 && !dataSaver ? <HeroStory story={item} place={locality} topic={topic} />
            : <NewsRow story={item} label={[locality, topic].filter(Boolean).join(' · ')} />}
          {index === 0 && teaserStories.length > 0 && <>
            <SectionTitle title={words.highlights} action={words.all} onAction={() => router.navigate({ pathname: '/explore', params: { mode: 'search' } })} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.teasers}>
              {teaserStories.map(story => <Pressable key={story.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/article/[id]', params: { id: story.id } })} style={s.teaser}>
                {!dataSaver && <ArticleCover path={story.cover_path} style={s.teaserPhoto} />}
                <Text numberOfLines={2} style={[s.teaserTitle, { color: p.text }]}>{story.title}</Text>
                {story.is_demo && <Text style={[s.meta, { color: p.muted }]}>{t('demo')}</Text>}
              </Pressable>)}
            </ScrollView>
          </>}
          {index === 0 && banner && <Advertisement item={banner} />}
          {ad && <Advertisement item={ad} />}
        </>;
      }} />
    <DistrictModal visible={sheet === 'district'} close={() => setSheet(undefined)} choose={account.setDistrict} language={language} district={district} />
    <Modal transparent visible={sheet === 'menu'} animationType="fade" onRequestClose={() => setSheet(undefined)}>
      <View style={s.overlay}><SafeAreaView style={[s.drawer, { backgroundColor: p.bg }]}>
        <ScrollView><View style={s.drawerTop}><BrandMark /><Text style={s.drawerBrand}>Rayalaseema Jagruthi</Text></View>
          {tabs.map(tab => <Pressable key={tab} style={s.drawerItem} accessibilityRole="button" onPress={() => { setSheet(undefined); router.navigate(tabPaths[tab]); }}>
            <Icon name={tabIcons[tab]} color={p.red} /><Text style={{ color: p.text }}>{words[tab]}</Text></Pressable>)}
          <Pressable style={s.drawerItem} accessibilityRole="button" onPress={() => { setSheet(undefined); openShorts(); }}><Icon name="layers" color={p.red} /><Text style={{ color: p.text }}>{words.shorts}</Text></Pressable>
        </ScrollView>
      </SafeAreaView><Pressable accessibilityRole="button" accessibilityLabel={words.close} style={{ flex: 1 }} onPress={() => setSheet(undefined)} /></View>
    </Modal>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  page: { flex: 1 }, masthead: { minHeight: 62, backgroundColor: '#970708', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  lockup: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 4 },
  brand: { color: '#fff', fontSize: 21, fontWeight: '800' }, english: { color: '#fff', fontSize: 12, fontWeight: '600' },
  controls: { paddingHorizontal: 10, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  segment: { flexDirection: 'row', borderRadius: 18 }, language: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 18 },
  active: { backgroundColor: '#a60808' }, controlText: { fontSize: 12, fontWeight: '700' },
  location: { flexShrink: 1, minHeight: 34, borderRadius: 18, paddingHorizontal: 8, flexDirection: 'row', gap: 4, alignItems: 'center' },
  teasers: { paddingHorizontal: 14, paddingBottom: 10, gap: 10 }, teaser: { width: 118, gap: 3 }, teaserPhoto: { width: 118, height: 65, borderRadius: 8 },
  teaserTitle: { fontSize: 13, fontWeight: '700' }, meta: { fontSize: 10 }, ad: { margin: 12, padding: 12, borderWidth: 1, borderRadius: 8 },
  overlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,.42)' }, drawer: { width: '75%' as const, maxWidth: 320 },
  drawerTop: { flexDirection: 'row', gap: 9, alignItems: 'center', backgroundColor: '#8a0304', padding: 15 },
  drawerBrand: { color: '#fff', fontWeight: '800' }, drawerItem: { flexDirection: 'row', paddingHorizontal: 20, minHeight: 50, alignItems: 'center', gap: 14 },
});
