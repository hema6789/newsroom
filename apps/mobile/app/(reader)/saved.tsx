import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FeedItem } from '@jagruthi/shared';
import { useReaderAccount } from '../../reader/account';
import { isNewsVideo } from '../../reader/videoSource';
import { Empty } from '../../ui/Controls';
import { labels } from '../../ui/labels';
import { NewsRow } from '../../ui/NewsRow';
import { useSaved } from '../../ui/newsData';
import { usePalette } from '../../ui/visual';

export default function SavedScreen() {
  const account = useReaderAccount();
  const language = account.language ?? 'te';
  const words = labels[language];
  const colors = usePalette();
  const { t } = useTranslation();
  const [tab, setTab] = useState<'articles' | 'videos'>('articles');
  const saved = useSaved(language, account.bookmarkIds);
  const articles: FeedItem[] = [];
  const videos: FeedItem[] = [];
  for (const story of saved.data ?? []) {
    (isNewsVideo(story.source_url) ? videos : articles).push(story);
  }
  const data = tab === 'videos' ? videos : articles;
  return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.bg }]}>
    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{words.saved}</Text>
    <View style={[styles.segment, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      {(['articles', 'videos'] as const).map((key) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === tab }}
        onPress={() => setTab(key)} style={[styles.tab, key === tab && styles.active]}>
        <Text style={[styles.label, { color: key === tab ? '#fff' : colors.text }]}>{words[key]} ({key === 'videos' ? videos.length : articles.length})</Text>
      </Pressable>)}
    </View>
    {account.storageError && <Text style={{ color: colors.red }} accessibilityLiveRegion="polite">{t('storageError')}</Text>}
    <FlatList data={data} keyExtractor={story => story.id} onRefresh={() => void saved.refetch()} refreshing={saved.isRefetching}
      ListEmptyComponent={<Empty busy={saved.isPending} error={saved.isError} retry={() => void saved.refetch()} message={t('savedEmpty')} />}
      renderItem={({ item }) => <NewsRow compact story={item} label={tab === 'videos' ? words.play : undefined}
        onOpen={() => router.push({ pathname: tab === 'videos' ? '/video/[id]' : '/article/[id]', params: { id: item.id } })} />} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, title: { textAlign: 'center', fontWeight: '800', fontSize: 18, paddingVertical: 12 },
  segment: { marginHorizontal: 14, marginBottom: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, flexDirection: 'row' },
  tab: { minHeight: 44, flex: 1, justifyContent: 'center', alignItems: 'center', padding: 4 },
  active: { borderRadius: 9, backgroundColor: '#a60808' }, label: { fontWeight: '700', fontSize: 14 },
});
