import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReaderAccount } from '../../reader/account';
import { isNewsVideo } from '../../reader/videoSource';
import { CategoryPicker, DistrictModal, Empty } from '../../ui/Controls';
import { labels } from '../../ui/labels';
import { NewsRow } from '../../ui/NewsRow';
import { useNews, useTaxonomy } from '../../ui/newsData';
import { Icon, usePalette } from '../../ui/visual';

export default function VideoFeed() {
  const account = useReaderAccount();
  const language = account.language ?? 'te';
  const words = labels[language];
  const colors = usePalette();
  const { t } = useTranslation();
  const taxonomy = useTaxonomy();
  const [category, setCategory] = useState<string>();
  const [district, setDistrict] = useState(account.district);
  const [picker, setPicker] = useState(false);
  const feed = useNews(language, { category, district }, true);
  const stories = feed.data?.pages.flat().filter(story => isNewsVideo(story.source_url)) ?? [];
  const districtName = taxonomy.data?.districts.find(item => item.slug === district)?.[language] ?? district ?? words.regional;
  return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.bg }]}>
    <FlatList data={stories} keyExtractor={story => story.id} refreshing={feed.isRefetching}
      onRefresh={() => void feed.refetch()} onEndReached={() => {
        if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
      }}
      ListHeaderComponent={<>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{words.videos}</Text>
        <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={[styles.filter, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Icon name="map-pin" size={16} color={colors.red} /><Text style={[styles.label, { color: colors.text }]}>{districtName}</Text>
          <Icon name="chevron-down" size={16} color={colors.muted} />
        </Pressable>
        {!!taxonomy.data?.categories.length && <CategoryPicker selected={category ?? ''} select={slug => setCategory(slug || undefined)}
          items={[{ slug: '', title: words.all }, ...taxonomy.data.categories.map(item => ({ slug: item.slug, title: item[language] }))]} />}
      </>}
      ListEmptyComponent={<Empty busy={feed.isPending} error={feed.isError} retry={() => void feed.refetch()} message={words.noVideos} />}
      ListFooterComponent={feed.isFetchNextPageError ? <Empty error message={t('error')} retry={() => void feed.fetchNextPage()} /> : undefined}
      renderItem={({ item }) => <NewsRow compact story={item} label={'▷  ' + words.play} onOpen={() => router.push({ pathname: '/video/[id]', params: { id: item.id } })} />} />
    <DistrictModal visible={picker} close={() => setPicker(false)} language={language} district={district} choose={setDistrict} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, title: { fontSize: 18, fontWeight: '800', paddingVertical: 12, textAlign: 'center' },
  filter: { minHeight: 44, paddingHorizontal: 12, gap: 6, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end',
    marginHorizontal: 14, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth }, label: { fontSize: 14, fontWeight: '700' },
});
