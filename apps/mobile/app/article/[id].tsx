import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand, feedItemSchema, publicCorrectionSchema } from '@jagruthi/shared';

export default function ArticleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const foreground = dark ? '#fffaf4' : brand.charcoal;
  const item = useQuery({
    queryKey: ['article-detail', id],
    queryFn: async ({ signal }) => {
      const valid = feedItemSchema.shape.id.parse(id);
      const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
      const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!origin || !key) throw new Error('Missing Supabase configuration');
      const fields = 'id,article_id,language,title,summary,source_url,is_demo,published_at,district,category,cover_path,has_body,body';
      const [response, corrections] = await Promise.all([
        fetch(`${origin}/rest/v1/published_news?select=${fields}&id=eq.${valid}`, { headers: { apikey: key }, signal }),
        fetch(`${origin}/rest/v1/rpc/public_article_corrections?p_id=${valid}`, { headers: { apikey: key }, signal }),
      ]);
      if (!response.ok || !corrections.ok) throw new Error('Article request failed');
      const story = feedItemSchema.extend({ body: feedItemSchema.shape.summary.nullable() }).array().parse(await response.json())[0];
      return story ? { ...story, corrections: publicCorrectionSchema.array().parse(await corrections.json()) } : null;
    },
  });

  return <SafeAreaView edges={['bottom']} style={[styles.screen, { backgroundColor: dark ? '#221c1e' : '#fffaf4' }]}>
    <Stack.Screen options={{ headerShown: true, title: t('article'), headerTintColor: brand.white, headerStyle: { backgroundColor: brand.red } }} />
    <ScrollView contentContainerStyle={styles.content}>
      {item.isPending ? <ActivityIndicator accessibilityLabel={t('loading')} color={dark ? brand.gold : brand.red} />
        : item.isError ? <>
          <Text style={{ color: foreground }}>{t('error')}</Text>
          <Pressable accessibilityRole="button" onPress={() => void item.refetch()}><Text style={[styles.link, { color: foreground }]}>{t('retry')}</Text></Pressable>
        </> : !item.data ? <Text style={{ color: foreground }}>{t('articleUnavailable')}</Text>
          : <>
            {item.data.is_demo && <Text style={{ color: foreground }}>{t('demo')}</Text>}
            <View style={styles.metaRow}>
              {item.data.category && <Text style={[styles.badge, { color: foreground }]}>{item.data.category}</Text>}
              {item.data.district && <Text style={[styles.badge, { color: foreground }]}>{item.data.district}</Text>}
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: foreground }]}>{item.data.title}</Text>
            <Text style={{ color: foreground }}>{new Date(item.data.published_at).toLocaleString(item.data.language)}</Text>
            <Text style={[styles.source, { color: foreground }]}>{t('source')}: {item.data.source_url}</Text>
            <Text style={[styles.body, { color: foreground }]}>{item.data.body ?? item.data.summary}</Text>
            <Pressable accessibilityRole="link" onPress={() => {
              if (item.data) void Linking.openURL(item.data.source_url).catch(() => {});
            }}><Text style={[styles.link, { color: foreground }]}>{t('source')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/report/[id]', params: { id } })}>
              <Text style={[styles.link, { color: foreground }]}>{t('reportNews')}</Text>
            </Pressable>
            {item.data.corrections.length > 0 && <View><Text style={[styles.correctionTitle, { color: foreground }]}>{t('corrections')}</Text>
              {item.data.corrections.map(({ corrected_at, reason }) => <Text key={corrected_at} style={{ color: foreground }}>{reason}</Text>)}</View>}
          </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, padding: 24 },
  title: { fontSize: 30, fontWeight: '800' },
  body: { fontSize: 18, lineHeight: 29 },
  source: { fontSize: 13, lineHeight: 19 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { backgroundColor: '#ffdb78', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, fontWeight: '700' },
  correctionTitle: { fontWeight: '800', marginTop: 10 },
  link: { textDecorationLine: 'underline', paddingVertical: 12 },
});
