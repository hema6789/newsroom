import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedItemSchema, feedPageSize, languageSchema, notificationSchema, publishedFeedUrl, taxonomySchema } from '@jagruthi/shared';
import { publicApi } from '../reader/presentation';
import { useReaderAccount } from '../reader/account';
import { Icon, usePalette } from '../ui/visual';

const tabs = ['all', 'breaking', 'local'] as const;
type Tab = typeof tabs[number];
const copy = {
  te: { all: 'అన్నీ', breaking: 'బ్రేకింగ్', local: 'స్థానిక', unread: 'చదవలేదు' },
  en: { all: 'All', breaking: 'Breaking', local: 'Local', unread: 'Unread' },
  hi: { all: 'सभी', breaking: 'ब्रेकिंग', local: 'स्थानीय', unread: 'अपठित' },
};

export default function Notifications() {
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ language?: string; district?: string }>();
  const account = useReaderAccount();
  const language = languageSchema.safeParse(params.language).data ?? account.language ?? languageSchema.safeParse(i18n.language).data ?? 'te';
  const district = taxonomySchema.shape.slug.safeParse(params.district).data ?? account.district ?? null;
  const colors = usePalette();
  const labels = copy[language];
  const [tab, setTab] = useState<Tab>('all');
  const cache = useQueryClient();
  const inbox = useQuery({
    queryKey: ['notifications', language, district],
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      const response = await fetch(origin + '/rest/v1/rpc/active_news_notifications', {
        method: 'POST', headers: { apikey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_language: language, p_district: district }), signal,
      });
      if (!response.ok) throw new Error('Notifications unavailable');
      return notificationSchema.array().parse(await response.json());
    },
  });
  const ids = (inbox.data ?? []).map(({ id }) => id);
  const storagePrefix = 'reader-notification-read:' + (account.user?.id ?? 'guest') + ':';
  const readKey = ['read-notifications', storagePrefix, ids];
  const read = useQuery({
    queryKey: readKey, enabled: ids.length > 0 && account.ready,
    queryFn: async () => {
      const entries = await AsyncStorage.multiGet(ids.map((id) => storagePrefix + id));
      return entries.flatMap(([key, value]) => value === '1' ? [key.slice(storagePrefix.length)] : []);
    },
  });
  const newsIds = [...new Set((inbox.data ?? []).flatMap(({ translation_id }) => translation_id ? [translation_id] : []))];
  const tags = useQuery({
    queryKey: ['notification-stories', language, newsIds], enabled: newsIds.length > 0 && tab !== 'all',
    queryFn: async ({ signal }) => {
      const { origin, apikey } = publicApi();
      const result: Record<string, { category: string | null; district: string | null }> = {};
      for (let i = 0; i < newsIds.length; i += feedPageSize) {
        const url = publishedFeedUrl(origin, language, { ids: newsIds.slice(i, i + feedPageSize) });
        const response = await fetch(url, { headers: { apikey }, signal });
        if (!response.ok) throw new Error('Notification categories unavailable');
        const stories = feedItemSchema.pick({ id: true, category: true, district: true }).array().parse(await response.json());
        for (const story of stories) result[story.id] = story;
      }
      return result;
    },
  });
  const list = (inbox.data ?? []).filter((notification) => {
    if (tab === 'all') return true;
    const story = tags.data?.[notification.translation_id ?? ''];
    return story?.category === tab || (tab === 'local' && !!district && story?.district === district);
  });
  const filtered = tab !== 'all' && newsIds.length > 0;
  const [writeFailed, setWriteFailed] = useState(false);
  function openNotification(id: string, storyId: string | null) {
    if (account.ready) {
      setWriteFailed(false);
      void AsyncStorage.setItem(storagePrefix + id, '1').then(() => {
        // Read the whole visible set, including marks that other screens already wrote.
        void cache.invalidateQueries({ queryKey: ['read-notifications', storagePrefix] });
      }).catch(() => setWriteFailed(true));
    }
    if (storyId) router.push({ pathname: '/article/[id]', params: { id: storyId } });
  }
  function refresh() {
    void inbox.refetch();
    if (filtered) void tags.refetch();
    if (ids.length && account.ready) void read.refetch();
  }

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.bg }]}>
    <Stack.Screen options={{ headerShown: true, title: t('notifications'), headerTitleAlign: 'center', headerTintColor: colors.text,
      headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false, headerTitleStyle: { fontSize: 17 }, headerStyle: { backgroundColor: colors.bg } }} />
    <View style={[styles.tabs, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {tabs.map((value) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }}
        style={[styles.tab, tab === value && styles.active]} onPress={() => setTab(value)}>
        <Text style={[styles.label, { color: tab === value ? '#fff' : colors.text }]}>{labels[value]}</Text>
      </Pressable>)}
    </View>
    {(read.isError || writeFailed) && <Text accessibilityLiveRegion="polite" style={[styles.stateText, { color: colors.red }]}>{t('storageError')}</Text>}
    {inbox.isPending || (filtered && tags.isPending) ? <ActivityIndicator style={styles.state} accessibilityLabel={t('loading')} color={colors.red} />
      : inbox.isError || (filtered && tags.isError) ? <View style={styles.state}>
        <Text style={{ color: colors.text }}>{t('notificationError')}</Text>
        <Pressable accessibilityRole="button" style={styles.retry} onPress={refresh}><Text style={{ color: colors.red }}>{t('retry')}</Text></Pressable>
      </View> : <FlatList data={list} keyExtractor={({ id }) => id}
        refreshing={inbox.isRefetching} onRefresh={refresh}
        ListEmptyComponent={<View style={styles.state}><View style={[styles.icon, { backgroundColor: colors.tint }]}><Icon name="bell" size={18} color={colors.red} /></View>
          <Text style={[styles.stateText, { color: colors.muted }]}>{t('notificationEmpty')}</Text></View>}
        renderItem={({ item }) => {
          const unread = !!read.data && !read.data.includes(item.id);
          return <Pressable accessibilityRole={item.translation_id ? 'link' : 'button'} style={[styles.row, { borderColor: colors.line }]}
            accessibilityLabel={[item.title, item.body, unread && labels.unread].filter(Boolean).join(', ')}
            onPress={() => openNotification(item.id, item.translation_id)}>
            <View style={[styles.icon, { backgroundColor: colors.tint }]}><Icon name="bell" size={18} color={colors.red} /></View>
            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.text, fontWeight: unread ? '800' : '600' }]}>{item.title}</Text>
              <Text style={[styles.body, { color: colors.muted }]}>{item.body}</Text>
              <Text style={[styles.meta, { color: colors.muted }]}>{new Date(item.visible_from).toLocaleString(language)}</Text>
            </View>
            {unread && <View style={[styles.dot, { backgroundColor: colors.red }]} />}
            {item.translation_id && <Icon name="chevron-right" size={18} color={colors.muted} />}
          </Pressable>;
        }} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, tabs: { marginHorizontal: 16, marginVertical: 8, borderRadius: 10, flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  tab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', padding: 4 }, active: { backgroundColor: '#a60808', borderRadius: 9 },
  label: { fontSize: 14, fontWeight: '700' }, state: { padding: 24, alignItems: 'center', gap: 9 }, stateText: { textAlign: 'center', fontSize: 14 },
  retry: { padding: 12 }, row: { paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', gap: 10, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1, gap: 3 },
  title: { fontSize: 15, lineHeight: 22 }, body: { fontSize: 13, lineHeight: 20 }, meta: { fontSize: 11 }, dot: { width: 7, height: 7, borderRadius: 4 },
});
