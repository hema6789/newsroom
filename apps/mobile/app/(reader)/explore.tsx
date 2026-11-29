import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Language } from '@jagruthi/shared';
import { useTranslation } from 'react-i18next';
import { useReaderAccount } from '../../reader/account';
import { CategoryPicker, Empty, SectionTitle } from '../../ui/Controls';
import { labels } from '../../ui/labels';
import { useNews, useTaxonomy } from '../../ui/newsData';
import { NewsRow } from '../../ui/NewsRow';
import { Icon, usePalette } from '../../ui/visual';

const backLabel = { te: 'వెనుకకు', en: 'Back', hi: 'वापस' };
const clearLabel = { te: 'తొలగించండి', en: 'Clear', hi: 'हटाएँ' };

function Header({ title, language, back }: { title: string; language: Language; back: () => void }) {
  const p = usePalette();
  return <View style={[s.bar, { borderColor: p.line }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={backLabel[language]} onPress={back} style={s.back}>
      <Icon name="chevron-left" size={22} color={p.text} /></Pressable>
    <Text accessibilityRole="header" style={[s.barTitle, { color: p.text }]}>{title}</Text>
  </View>;
}

const categoriesOrder = ['breaking','local','politics','andhra-pradesh','telangana','national','international','cinema','sports','business','technology','education','jobs','agriculture','health','devotional','lifestyle'];
const order = (slug: string) => { const idx = categoriesOrder.indexOf(slug); return idx < 0 ? categoriesOrder.length : idx; };

function SearchScreen({ language, back }: { language: Language; back: () => void }) {
  const p = usePalette();
  const c = labels[language];
  const { t } = useTranslation();
  const storageKey = 'reader-search-' + language;
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [storageError, setStorageError] = useState(false);
  const saved = useRef<string[]>([]);
  const dirty = useRef(false);
  const writes = useRef(Promise.resolve());
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const news = useNews(language, { search: term }, false, !!term);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      if (!active || !raw || dirty.current) return;
      const entries = JSON.parse(raw);
      if (Array.isArray(entries)) {
        saved.current = entries.filter((v): v is string => typeof v === 'string' && !!v.trim()).slice(0, 6);
        setRecent(saved.current);
      }
    }).catch(() => { if (active) setStorageError(true); });
    return () => { active = false; };
  }, [storageKey]);
  useEffect(() => {
    const delay = setTimeout(() => setTerm(query.trim()), 280);
    return () => clearTimeout(delay);
  }, [query]);
  function remember(text: string) {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    dirty.current = true;
    const values = [clean, ...saved.current.filter((v) => v !== clean)].slice(0, 6);
    saved.current = values; setRecent(values);
    writes.current = writes.current.then(() => AsyncStorage.setItem(storageKey, JSON.stringify(values)))
      .catch(() => setStorageError(true));
  }
  const typing = query.trim() !== term;
  const results = typing ? [] : Array.from(new Map(news.data?.pages.flat().map((story) => [story.id, story])).values());
  return <>
    <Header title={c.search} language={language} back={back} />
    <View style={[s.inputWrap, { borderColor: p.line, backgroundColor: p.surface }]}>
      <Icon name="search" size={17} color={p.muted} />
      <TextInput ref={input} autoFocus value={query} onChangeText={setQuery} placeholder={c.search}
        accessibilityLabel={c.search} placeholderTextColor={p.muted} maxLength={120} returnKeyType="search"
        onSubmitEditing={() => { remember(query); setTerm(query.trim()); Keyboard.dismiss(); }} style={[s.input, { color: p.text }]} />
      {query.length > 0 && <Pressable accessibilityLabel={clearLabel[language]} accessibilityRole="button" style={s.clear}
        onPress={() => { setQuery(''); setTerm(''); input.current?.focus(); }}><Icon name="x" size={17} color={p.muted} /></Pressable>}
    </View>
    {storageError && <Text style={[s.note, { color: p.muted }]}>{t('storageError')}</Text>}
    {query.trim() ? <FlatList data={results} keyExtractor={(item) => item.id} keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => <NewsRow story={item} compact onOpen={() => {
        remember(term); router.push({ pathname: '/article/[id]', params: { id: item.id } });
      }} />}
      ListEmptyComponent={<Empty busy={typing || news.isPending} error={!typing && news.isError} message={t('noMatches')} retry={() => void news.refetch()} />}
      ListFooterComponent={news.isFetchingNextPage ? <ActivityIndicator color={p.red} /> : undefined}
      onEndReachedThreshold={0.5} onEndReached={() => { if (!typing && news.hasNextPage && !news.isFetching) void news.fetchNextPage(); }} />
      : recent.length > 0 && <ScrollView keyboardShouldPersistTaps="handled"><SectionTitle title={c.recent} />
        {recent.map((value) => <Pressable key={value} accessibilityRole="button" style={[s.recent, { borderColor: p.line }]}
          onPress={() => { setQuery(value); setTerm(value); Keyboard.dismiss(); }}>
          <Icon name="clock" size={16} color={p.muted} /><Text style={{ color: p.text, flex: 1 }}>{value}</Text><Icon name="arrow-up-left" size={14} color={p.muted} />
        </Pressable>)}
      </ScrollView>}
  </>;
}

export default function Explore() {
  const language = useReaderAccount().language ?? 'te';
  const p = usePalette();
  const c = labels[language];
  const { t } = useTranslation();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isSearch = mode === 'search';
  const taxonomy = useTaxonomy(!isSearch);
  const back = useCallback(() => { Keyboard.dismiss(); router.setParams({ mode: 'categories' }); }, []);
  useFocusEffect(useCallback(() => {
    if (!isSearch) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [isSearch, back]));
  const items = [...(taxonomy.data?.categories ?? [])].sort((a, b) => order(a.slug) - order(b.slug))
    .map((v) => ({ slug: v.slug, title: v[language] }));
  return <SafeAreaView edges={['top','left','right']} style={[s.page, { backgroundColor: p.bg }]}>
    {isSearch ? <SearchScreen key={language} language={language} back={back} /> : <>
      <Header title={c.browse} language={language} back={() => router.navigate('/home')} />
      <ScrollView>
        <Pressable accessibilityRole="button" style={[s.inputWrap, { borderColor: p.line, backgroundColor: p.surface }]}
          onPress={() => router.setParams({ mode: 'search' })}>
          <Icon name="search" size={17} color={p.muted} /><Text style={{ color: p.muted }}>{c.search}</Text>
        </Pressable>
        {items.length ? <CategoryPicker grid items={items} select={(category) => router.navigate({ pathname: '/home', params: { category } })} />
          : <Empty busy={taxonomy.isPending} error={taxonomy.isError} message={t('empty')} retry={() => void taxonomy.refetch()} />}
      </ScrollView>
    </>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1 }, bar: { minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'center', paddingHorizontal: 48 },
  barTitle: { fontWeight: '800', fontSize: 19, textAlign: 'center' }, back: { position: 'absolute', left: 2, minHeight: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { marginHorizontal: 12, marginTop: 10, marginBottom: 5, minHeight: 44, borderWidth: 1, borderRadius: 12, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 15, paddingVertical: 8 }, clear: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', minHeight: 46, gap: 10, marginHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth }, note: { margin: 12, fontSize: 12 },
});
