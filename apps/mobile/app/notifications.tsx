import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand, languageSchema, notificationSchema, taxonomySchema } from '@jagruthi/shared';

export default function Notifications() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ language?: string; district?: string }>();
  const language = languageSchema.safeParse(params.language).data ?? 'te';
  const district = taxonomySchema.shape.slug.safeParse(params.district).data ?? null;
  const dark = useColorScheme() === 'dark';
  const foreground = dark ? brand.white : brand.charcoal;
  const inbox = useQuery({
    queryKey: ['notifications', language, district],
    queryFn: async ({ signal }) => {
      const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
      const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!origin || !key) throw new Error('Missing reader configuration');
      const response = await fetch(`${origin}/rest/v1/rpc/active_news_notifications`, {
        method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_language: language, p_district: district }), signal,
      });
      if (!response.ok) throw new Error('Notifications request failed');
      return notificationSchema.array().parse(await response.json());
    },
  });
  return <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: dark ? '#221c1e' : '#fffaf4' }}>
    <Stack.Screen options={{ headerShown: true, title: t('notifications'), headerTintColor: brand.white, headerStyle: { backgroundColor: brand.red } }} />
    {inbox.isPending ? <ActivityIndicator style={styles.center} accessibilityLabel={t('loading')} color={dark ? brand.gold : brand.red} />
      : inbox.isError ? <View style={styles.center}>
        <Text style={{ color: foreground }}>{t('notificationError')}</Text>
        <Pressable accessibilityRole="button" style={styles.row} onPress={() => void inbox.refetch()}>
          <Text style={{ color: foreground, textDecorationLine: 'underline' }}>{t('retry')}</Text>
        </Pressable>
      </View> : <FlatList data={inbox.data} keyExtractor={({ id }) => id}
        refreshing={inbox.isRefetching} onRefresh={() => void inbox.refetch()}
        ListEmptyComponent={<Text style={[styles.row, { color: foreground }]}>{t('notificationEmpty')}</Text>}
        renderItem={({ item }) => {
          const text = <>
            <Text style={{ color: foreground, fontSize: 18, fontWeight: '700' }}>{item.title}</Text>
            <Text style={{ color: foreground }}>{item.body}</Text>
            <Text style={{ color: foreground }}>{new Date(item.visible_from).toLocaleString(language)}</Text>
          </>;
          const story = item.translation_id;
          return story ? <Pressable style={styles.row} accessibilityRole="link"
            onPress={() => router.push({ pathname: '/article/[id]', params: { id: story } })}>{text}</Pressable>
            : <View style={styles.row}>{text}</View>;
        }} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  center: { margin: 24, alignItems: 'center' },
  row: { padding: 18, gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#c8b7b8' },
});
