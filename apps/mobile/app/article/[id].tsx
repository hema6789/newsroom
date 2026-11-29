import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedItemSchema, publishedFeedUrl, taxonomySchema, type Language } from '@jagruthi/shared';
import { useReaderAccount } from '../../reader/account';
import { useReaderAppearance } from '../../reader/appearance';
import { ArticleCover, IconButton, publicApi, usePublishedStory } from '../../reader/presentation';
import { Icon, usePalette } from '../../ui/visual';
import { isNewsVideo } from '../../reader/videoSource';
import { labels as readerLabels } from '../../ui/labels';
import { useAppSettings, useRecordView } from '../../reader/settings';

const words = {
  te: { related: 'సంబంధిత వార్తలు', size: 'అక్షరాల పరిమాణం', publisher: 'రాయలసీమ జాగృతి', linkError: 'లింక్ తెరవలేకపోయాం.' },
  hi: { related: 'संबंधित समाचार', size: 'अक्षर का आकार', publisher: 'रायलसीमा जागृति', linkError: 'लिंक नहीं खोला जा सका।' },
  en: { related: 'Related news', size: 'Text size', publisher: 'Rayalaseema Jagruthi', linkError: 'Unable to open the link.' },
};

export default function ArticleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const uiLang = (i18n.language in words ? i18n.language : 'te') as Language;
  const labels = words[uiLang];
  const colors = usePalette();
  const { bookmarkIds, toggleBookmark, ready, storageError } = useReaderAccount();
  const { fontSize, setFontSize, dataSaver } = useReaderAppearance();
  const article = usePublishedStory(id);
  const story = article.data;
  const settings = useAppSettings();
  useRecordView(story ? id : undefined);
  const [actionError, setActionError] = useState('');
  const saved = bookmarkIds.includes(id);
  const related = useQuery({
    queryKey: ['related', story?.language, story?.category, id], enabled: !!story?.category,
    queryFn: async ({ signal }) => {
      if (!story?.category) return [];
      const { origin, apikey } = publicApi();
      const url = publishedFeedUrl(origin, story.language, { category: story.category });
      const response = await fetch(url, { headers: { apikey }, signal });
      if (!response.ok) throw new Error('Related stories unavailable');
      return feedItemSchema.array().parse(await response.json()).filter((item) => item.id !== id).slice(0, 3);
    },
  });
  const districtLabel = useQuery({
    queryKey: ['district-label', story?.district], enabled: !!story?.district,
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      const slug = taxonomySchema.shape.slug.parse(story?.district);
      const response = await fetch(origin + '/rest/v1/districts?select=slug,te,en,hi&slug=eq.' + slug, { headers: { apikey }, signal });
      if (!response.ok) throw new Error('District unavailable');
      return taxonomySchema.array().parse(await response.json())[0] ?? null;
    },
  });

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.bg }]}>
    <Stack.Screen options={{
      headerShown: true, title: '', headerTintColor: colors.text, headerStyle: { backgroundColor: colors.bg },
      headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false,
      headerRight: () => story ? <View style={styles.actions}>
        <IconButton name="bookmark" label={t(saved ? 'removeBookmark' : 'bookmark')} selected={saved}
          disabled={!ready} onPress={() => toggleBookmark(id)} />
        {settings.allowSharing && <IconButton name="share-2" label={t('share')} onPress={() => {
          const message = [story.is_demo ? t('demo') : '', story.title, story.source_url].filter(Boolean).join('\n');
          void Share.share({ message }).catch(() => setActionError(labels.linkError));
        }} />}
      </View> : null,
    }} />
    {article.isPending ? <ActivityIndicator accessibilityLabel={t('loading')} color={colors.red} style={styles.state} />
      : !story || article.isError ? <View style={styles.state}>
        <Text style={{ color: colors.text }}>{t(article.isError ? 'error' : 'articleUnavailable')}</Text>
        {article.isError && <Pressable accessibilityRole="button" onPress={() => void article.refetch()}>
          <Text style={[styles.link, { color: colors.red }]}>{t('retry')}</Text>
        </Pressable>}
      </View> : <>
        <ScrollView contentContainerStyle={styles.content}>
          {isNewsVideo(story.source_url) ? <Pressable accessibilityRole="button" accessibilityLabel={readerLabels[uiLang].play}
            style={styles.playbackLink} onPress={() => router.push({ pathname: '/video/[id]', params: { id } })}>
            {!dataSaver && <ArticleCover path={story.cover_path} style={styles.cover} />}
            <View style={styles.playbackBadge}><Icon name="play" size={18} color="#fff" />
              <Text style={styles.playbackLabel}>{readerLabels[uiLang].play}</Text></View>
          </Pressable> : !dataSaver && <ArticleCover path={story.cover_path} style={styles.cover} />}
          <View style={styles.badges}>
            {!!story.district && <Text style={[styles.badge, { color: colors.red, backgroundColor: colors.tint }]}>
              {districtLabel.data?.[uiLang] ?? story.district}
            </Text>}
            {story.is_demo && <Text style={[styles.meta, { color: colors.muted }]}>{t('demo')}</Text>}
          </View>
          <Text accessibilityRole="header" style={[styles.headline, { color: colors.text }]}>{story.title}</Text>
          <View style={styles.byline}>
            <View style={styles.seal}><Icon name="feather" size={16} color="#780000" /></View>
            <View style={styles.copy}>
              <Text style={[styles.publisher, { color: colors.text }]}>{labels.publisher}</Text>
              <Text style={[styles.meta, { color: colors.muted }]}>{new Date(story.published_at).toLocaleString(uiLang)}</Text>
            </View>
          </View>
          {(story.body || story.summary).split(/\n\s*\n/).filter(Boolean).map((paragraph, index) =>
            <Text key={index} selectable style={{ fontSize, lineHeight: Math.ceil(fontSize * 1.62), color: colors.text }}>{paragraph}</Text>)}
          {settings.showSource && <Pressable accessibilityRole="link" style={[styles.ruleAction, { borderColor: colors.line }]}
            onPress={() => void Linking.openURL(story.source_url).catch(() => setActionError(labels.linkError))}>
            <View style={styles.copy}>
              <Text style={[styles.meta, { color: colors.muted }]}>{t('source')}</Text>
              <Text numberOfLines={1} style={[styles.publisher, { color: colors.text }]}>{new URL(story.source_url).hostname}</Text>
            </View>
            <Icon name="external-link" size={18} color={colors.red} />
          </Pressable>}
          {story.corrections.length > 0 && <View style={styles.contentGroup}>
            <Text style={[styles.heading, { color: colors.text }]}>{t('corrections')}</Text>
            {story.corrections.map(({ corrected_at, reason }) => <Text key={corrected_at} style={{ color: colors.text }}>{reason}</Text>)}
          </View>}
          <Pressable accessibilityRole="button" style={[styles.ruleAction, { borderColor: colors.line }]}
            onPress={() => router.push({ pathname: '/report/[id]', params: { id } })}>
            <Text style={[styles.link, { color: colors.red }]}>{t('reportNews')}</Text>
            <Icon name="flag" size={18} color={colors.red} />
          </Pressable>
          {!!related.data?.length && <View style={styles.contentGroup}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{labels.related}</Text>
            {related.data.map((item) => <Pressable key={item.id} accessibilityRole="link" style={[styles.ruleAction, { borderColor: colors.line }]}
              onPress={() => router.push({ pathname: '/article/[id]', params: { id: item.id } })}>
              {!dataSaver && <ArticleCover path={item.cover_path} style={styles.thumb} />}
              <View style={styles.copy}><Text style={[styles.publisher, { color: colors.text }]}>{item.title}</Text>
                {item.is_demo && <Text style={{ color: colors.muted }}>{t('demo')}</Text>}</View>
            </Pressable>)}
          </View>}
          {(!!actionError || storageError) && <Text accessibilityLiveRegion="polite" style={{ color: colors.red }}>{actionError || t('storageError')}</Text>}
        </ScrollView>
        <View style={[styles.sizeBar, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {([16, 18, 20] as const).map((size, index) => <Pressable key={size} accessibilityRole="button"
            accessibilityState={{ selected: fontSize === size }} accessibilityLabel={labels.size + ' ' + size}
            style={styles.sizeButton} onPress={() => setFontSize(size)}>
            <Text style={{ fontSize: size, fontWeight: '700', color: fontSize === size ? colors.red : colors.text }}>{['A−', 'A', 'A+'][index]}</Text>
          </Pressable>)}
        </View>
      </>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  cover: { width: '100%', aspectRatio: 1.9, borderRadius: 10 },
  playbackLink: { minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  playbackBadge: { position: 'absolute', minHeight: 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#780000' },
  playbackLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
  headline: { fontSize: 23, lineHeight: 32, fontWeight: '800' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  badge: { fontWeight: '700', fontSize: 12, borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 9 }, seal: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffdc77', alignItems: 'center', justifyContent: 'center' },
  publisher: { fontSize: 14, fontWeight: '700' }, meta: { fontSize: 12 }, copy: { flex: 1, gap: 3 },
  ruleAction: { minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  heading: { fontSize: 17, fontWeight: '800' }, contentGroup: { gap: 8 }, thumb: { width: 76, height: 54, borderRadius: 6 },
  link: { fontWeight: '700', paddingVertical: 8 }, state: { padding: 24, alignItems: 'center', gap: 8 },
  sizeBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth }, sizeButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
