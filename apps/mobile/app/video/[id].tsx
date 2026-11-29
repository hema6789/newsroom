import { useEvent } from 'expo';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReaderAccount } from '../../reader/account';
import { IconButton, usePublishedStory } from '../../reader/presentation';
import { isNewsVideo } from '../../reader/videoSource';
import { useAppSettings, useRecordView } from '../../reader/settings';
import { Empty } from '../../ui/Controls';
import { labels } from '../../ui/labels';
import { Icon, usePalette } from '../../ui/visual';

function Playback({ source, retry, unavailable, label }: { source: string; retry: string; unavailable: string; label: string }) {
  const colors = usePalette();
  const player = useVideoPlayer(source);
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [attempt, setAttempt] = useState(false);
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  return <>
    <VideoView accessibilityLabel={label} style={styles.player} player={player} nativeControls
      contentFit="contain" fullscreenOptions={{ enable: true }} />
    {status === 'error' && <View style={styles.error}>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{unavailable}</Text>
      <Pressable accessibilityRole="button" disabled={attempt} style={styles.retry} onPress={() => {
        setAttempt(true);
        void player.replaceAsync(source).catch(() => {}).finally(() => setAttempt(false));
      }}><Text style={{ color: colors.red }}>{retry}</Text></Pressable>
    </View>}
  </>;
}

export default function VideoDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const article = usePublishedStory(id);
  const story = article.data;
  const settings = useAppSettings();
  useRecordView(story ? id : undefined);
  const account = useReaderAccount();
  const language = account.language ?? 'te';
  const words = labels[language];
  const { t } = useTranslation();
  const p = usePalette();
  const unavailable = { te: 'ఈ వీడియోను ప్లే చేయలేకపోయాం.', hi: 'यह वीडियो नहीं चल सका।', en: 'This video could not be played.' }[language];
  const [shareFailed, setShareFailed] = useState(false);
  const saved = account.bookmarkIds.includes(id);
  return <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: p.bg }]}>
    <Stack.Screen options={{ headerShown: true, headerTitleAlign: 'center', title: words.videos, headerTintColor: p.text,
      headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false, headerStyle: { backgroundColor: p.bg } }} />
    {!story || article.isError || !isNewsVideo(story.source_url)
      ? <Empty busy={article.isPending} error={article.isError} retry={() => void article.refetch()} message={t('articleUnavailable')} />
      : <ScrollView contentContainerStyle={styles.content}>
        <Playback source={story.source_url} retry={t('retry')} unavailable={unavailable} label={story.title} />
        <View style={styles.copy}>
          {story.is_demo && <Text style={[styles.meta, { color: p.red }]}>{t('demo')}</Text>}
          <Text accessibilityRole="header" style={[styles.title, { color: p.text }]}>{story.title}</Text>
          <View style={styles.actions}>
            <Text style={[styles.date, { color: p.muted }]}>{new Date(story.published_at).toLocaleDateString(language)}</Text>
            <IconButton name="bookmark" label={t(saved ? 'removeBookmark' : 'bookmark')} selected={saved} disabled={!account.ready} onPress={() => account.toggleBookmark(id)} />
            {settings.allowSharing && <IconButton name="share-2" label={t('share')} onPress={() => {
              setShareFailed(false);
              void Share.share({ message: [story.is_demo && t('demo'), story.title, story.source_url].filter(Boolean).join('\n') }).catch(() => setShareFailed(true));
            }} />}
          </View>
          {(shareFailed || account.storageError) && <Text style={{ color: p.red }} accessibilityLiveRegion="polite">{t(shareFailed ? 'error' : 'storageError')}</Text>}
          <Text style={[styles.summary, { color: p.text }]}>{story.summary}</Text>
          <Pressable style={[styles.fullStory, { borderColor: p.line }]} accessibilityRole="link"
            onPress={() => router.push({ pathname: '/article/[id]', params: { id } })}>
            <Text style={[styles.meta, { color: p.text }]}>{t('readArticle')}</Text><Icon name="chevron-right" size={18} color={p.red} />
          </Pressable>
        </View>
      </ScrollView>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { paddingBottom: 24 }, player: { width: '100%' as const, aspectRatio: 16 / 9, backgroundColor: '#111' },
  copy: { padding: 16, gap: 9 }, title: { fontWeight: '800', fontSize: 21, lineHeight: 29 },
  actions: { flexDirection: 'row', alignItems: 'center' }, date: { flex: 1, fontSize: 12 }, meta: { fontSize: 14, fontWeight: '700' },
  summary: { fontSize: 15, lineHeight: 23 }, fullStory: { minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  error: { gap: 8, padding: 12, alignItems: 'center' }, retry: { padding: 10 },
});
