import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { FeedItem } from '@jagruthi/shared';
import { ArticleCover, IconButton } from '../reader/presentation';
import { useReaderAccount } from '../reader/account';
import { useReaderAppearance } from '../reader/appearance';
import { usePalette } from './visual';

export function NewsRow({ story, label, onOpen, compact = false }: { story: FeedItem; label?: string; onOpen?: () => void; compact?: boolean }) {
  const p = usePalette();
  const { t } = useTranslation();
  const { dataSaver } = useReaderAppearance();
  const account = useReaderAccount();
  const saved = account.bookmarkIds.includes(story.id);
  return <View style={[s.row, { borderBottomColor: p.line }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={story.title} onPress={onOpen ?? (() => router.push({
      pathname: '/article/[id]', params: { id: story.id },
    }))} style={s.article}>
      {!dataSaver && <ArticleCover path={story.cover_path} style={compact ? s.small : s.photo} />}
      <View style={s.copy}>
        {label && <Text numberOfLines={1} style={[s.label, { color: p.red }]}>{label}</Text>}
        <Text numberOfLines={3} style={[s.headline, { color: p.text }]}>{story.title}</Text>
        {!compact && <Text numberOfLines={2} style={[s.summary, { color: p.muted }]}>{story.summary}</Text>}
        <Text style={[s.meta, { color: p.muted }]}>
          {new Date(story.published_at).toLocaleDateString(story.language, { day: 'numeric', month: 'short' })}
          {story.is_demo && '  ·  ' + t('demo')}
        </Text>
      </View>
    </Pressable>
    <View style={s.actions}>
      <IconButton name="bookmark" label={t(saved ? 'removeBookmark' : 'bookmark')} selected={saved} onPress={() => account.toggleBookmark(story.id)} />
      <IconButton name="share-2" label={t('share')} onPress={() => void Share.share({ message: [story.is_demo && t('demo'), story.title, story.source_url].filter(Boolean).join('\n') }).catch(() => {})} />
    </View>
  </View>;
}
const s = StyleSheet.create({
  row: { paddingHorizontal: 14, paddingTop: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  article: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 }, copy: { flex: 1, gap: 3 },
  photo: { width: 96, height: 76, borderRadius: 8 }, small: { width: 78, height: 62, borderRadius: 7 },
  label: { fontSize: 11, fontWeight: '800' }, headline: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  summary: { fontSize: 13, lineHeight: 19 }, meta: { fontSize: 11 }, actions: { flexDirection: 'row', justifyContent: 'flex-end' },
});
