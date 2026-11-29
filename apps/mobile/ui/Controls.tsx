import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { Language } from '@jagruthi/shared';
import { DistrictSelection } from '../reader/ReaderSetup';
import { useTaxonomy } from './newsData';
import { categoryIcons } from './labels';
import { Icon, usePalette } from './visual';

export function DistrictModal({ visible, close, language, district, choose }: {
  visible: boolean; close: () => void; language: Language; district?: string; choose: (value?: string) => void;
}) {
  const taxonomy = useTaxonomy(visible);
  return <Modal visible={visible} animationType="slide" onRequestClose={close}><SafeAreaView style={{ flex: 1 }}>
    {visible && <DistrictSelection language={language} selected={district} options={taxonomy.data?.districts ?? []}
      loading={taxonomy.isPending} failed={taxonomy.isError} onRetry={() => void taxonomy.refetch()}
      onBack={close} onContinue={value => { choose(value); close(); }} />}
  </SafeAreaView></Modal>;
}
export function Empty({ busy, error, message, retry }: { busy?: boolean; error?: boolean; message: string; retry?: () => void }) {
  const p = usePalette();
  const { t } = useTranslation();
  return <View style={s.empty}>{busy ? <ActivityIndicator color={p.red} /> : <>
    <Text accessibilityLiveRegion="polite" style={{ color: p.muted, textAlign: 'center' }}>{error ? t('error') : message}</Text>
    {error && retry && <Pressable accessibilityRole="button" onPress={retry}><Text style={{ color: p.red, padding: 12 }}>{t('retry')}</Text></Pressable>}
  </>}</View>;
}
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const p = usePalette();
  return <View style={s.section}><View style={s.rule} /><Text accessibilityRole="header" style={[s.sectionText, { color: p.text }]}>{title}</Text>
    {action && <Pressable accessibilityRole="button" onPress={onAction} style={s.select}><Text style={{ color: p.red, fontWeight: '700' }}>{action}</Text><Icon name="chevron-right" size={15} color={p.red} /></Pressable>}
  </View>;
}
export function CategoryPicker({ items, selected, select, grid = false }: {
  items: { slug: string; title?: string }[]; selected?: string; select: (slug: string) => void; grid?: boolean;
}) {
  const p = usePalette();
  const nodes = items.map((item: { slug: string; title?: string }) => {
    const [icon, color] = categoryIcons[item.slug] ?? ['grid', '#655a80'];
    const active = selected === item.slug;
    return <Pressable key={item.slug} accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={() => select(item.slug)} style={[grid ? s.tile : s.shortcut, {
        backgroundColor: active ? '#a60808' : p.bg, borderColor: p.line,
      }]}>
      <View style={[s.iconPill, { backgroundColor: active ? '#a60808' : color + '15' }]}>
        <Icon name={icon} size={19} color={active ? '#fff' : p.dark ? '#f0c78d' : color} />
      </View>
      <Text numberOfLines={grid ? 2 : 1} style={[s.shortcutText, { color: active ? '#fff' : p.text }]}>{item.title ?? item.slug}</Text>
    </Pressable>;
  });
  return grid ? <View style={s.grid}>{nodes}</View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>{nodes}</ScrollView>;
}
const s = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 44 },
  sectionText: { flex: 1, fontSize: 17, fontWeight: '800' }, rule: { height: 18, width: 3, borderRadius: 2, backgroundColor: '#a60808' },
  select: { flexDirection: 'row', alignItems: 'center', minHeight: 44 }, empty: { alignItems: 'center', gap: 8, padding: 22 },
  strip: { paddingHorizontal: 9, paddingVertical: 4, gap: 3, alignItems: 'center' },
  shortcut: { minHeight: 50, minWidth: 58, paddingHorizontal: 7, justifyContent: 'center', alignItems: 'center', borderRadius: 10, gap: 2 },
  iconPill: { width: 34, height: 25, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  grid: { padding: 12, gap: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '48.5%', minHeight: 72, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', gap: 6 },
});
