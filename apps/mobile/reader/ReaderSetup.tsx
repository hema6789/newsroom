import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Language, Taxonomy } from '@jagruthi/shared';
import { BrandMark, Icon, usePalette } from '../ui/visual';
import fort from '../assets/rayalaseema-fort.png';

export const languages = [
  { code: 'te', name: 'తెలుగు', subtitle: 'Telugu', glyph: 'తె' },
  { code: 'en', name: 'English', subtitle: '', glyph: 'EN' },
  { code: 'hi', name: 'हिन्दी', subtitle: 'Hindi', glyph: 'हि' },
] as const;
const copy = {
  te: { next: 'కొనసాగించండి', pick: 'మీ భాషను ఎంచుకోండి', location: 'మీ జిల్లాను ఎంచుకోండి', search: 'జిల్లాను వెతకండి', state: 'ఆంధ్రప్రదేశ్', all: 'అన్ని జిల్లాలు', later: 'తర్వాత ఎంచుకోండి', back: 'వెనుకకు', retry: 'మళ్లీ ప్రయత్నించండి', error: 'జిల్లాలు లోడ్ కాలేదు', empty: 'సరిపోలే జిల్లాలు లేవు' },
  en: { next: 'Continue', pick: 'Choose your language', location: 'Choose your district', search: 'Search districts', state: 'Andhra Pradesh', all: 'All districts', later: 'Choose later', back: 'Back', retry: 'Try again', error: 'Districts could not load', empty: 'No matching districts' },
  hi: { next: 'जारी रखें', pick: 'अपनी भाषा चुनें', location: 'अपना ज़िला चुनें', search: 'ज़िला खोजें', state: 'आंध्र प्रदेश', all: 'सभी ज़िले', later: 'बाद में चुनें', back: 'वापस', retry: 'फिर कोशिश करें', error: 'ज़िले लोड नहीं हुए', empty: 'कोई ज़िला नहीं मिला' },
};

export function BrandSplash() {
  return <View style={s.splash}>
    <Image accessible={false} source={fort} resizeMode="cover" style={s.splashImage} />
    <View style={s.splashOverlay} />
    <View style={s.splashLockup}>
      <BrandMark size={62} />
      <Text accessibilityRole="header" style={s.splashTitle}>రాయలసీమ <Text style={{ color: '#ffbf00' }}>జాగృతి</Text></Text>
      <Text style={s.splashName}>Rayalaseema Jagruthi</Text>
      <Text style={s.tagline}>ప్రజల స్వరం – నిజాల ప్రతిబింబం</Text>
      <Text style={s.splashTagline}>Voice of the People. Power of Truth.</Text>
    </View>
    <ActivityIndicator accessibilityLabel="Loading" color="#ffbf00" style={s.spinner} />
  </View>;
}

function Steps({ step }: { step: number }) {
  return <View accessible={false} style={s.steps}>
    {[1, 2].map((n) => <View key={n} style={[s.dot, step === n && s.currentDot]} />)}
  </View>;
}

function ContinueButton({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.cta, pressed && { opacity: 0.84 }]}>
    <Text style={s.ctaText}>{title}</Text><Icon name="arrow-right" size={18} color="#fff" />
  </Pressable>;
}

export function LanguageSelection({ onContinue, initial = 'te' }: {
  onContinue: (language: Language) => void; initial?: Language;
}) {
  const [selected, setSelected] = useState<Language>(initial);
  const p = usePalette();
  const words = copy[selected];
  return <View style={[s.page, { backgroundColor: p.surface }]}>
    <ScrollView contentContainerStyle={s.languageBody}>
      <View style={s.wordmark}><BrandMark size={47} /><View>
        <Text style={[s.brandTelugu, { color: p.red }]}>రాయలసీమ జాగృతి</Text>
        <Text style={[s.brandEnglish, { color: p.text }]}>Rayalaseema Jagruthi</Text>
      </View></View>
      <Text accessibilityRole="header" style={[s.title, { color: p.text }]}>{words.pick}</Text>
      <Text style={[s.subtitle, { color: p.muted }]}>{selected === 'en' ? 'మీ భాషను ఎంచుకోండి' : 'Choose Your Language'}</Text>
      <View accessibilityRole="radiogroup" style={s.languageCards}>
        {languages.map((language) => {
          const active = selected === language.code;
          return <Pressable key={language.code} accessibilityRole="radio" accessibilityState={{ checked: active }}
            accessibilityLabel={language.name} onPress={() => setSelected(language.code)}
            style={[s.card, { borderColor: active ? '#a60808' : p.line, backgroundColor: active ? '#a60808' : p.bg }]}>
            <View style={[s.glyph, { backgroundColor: active ? '#ffbf00' : p.tint }]}>
              <Text style={[s.glyphText, { color: active ? '#402600' : p.red }]}>{language.glyph}</Text>
            </View>
            <Text style={[s.languageText, { color: active ? '#fff' : p.text }]}>{language.name}</Text>
            {language.subtitle ? <Text style={{ color: active ? '#fff' : p.muted }}>{language.subtitle}</Text> : null}
            {active && <View style={s.trailing}><Icon color="#fff" name="check" size={20} /></View>}
          </Pressable>;
        })}
      </View>
    </ScrollView>
    <View style={s.footer}><ContinueButton title={words.next} onPress={() => onContinue(selected)} /><Steps step={1} /></View>
  </View>;
}

export function DistrictSelection({ language, options, selected, loading, failed, onRetry, onContinue, onBack }: {
  language: Language; options: Taxonomy[]; selected?: string; loading?: boolean; failed?: boolean;
  onRetry?: () => void; onContinue: (district?: string) => void; onBack?: () => void;
}) {
  const words = copy[language];
  const p = usePalette();
  const [choice, setChoice] = useState(selected);
  const [search, setSearch] = useState('');
  const term = search.trim().toLocaleLowerCase();
  const shown = options.filter((item) => [item.slug, item.te, item.hi, item.en].some((name) => name.toLocaleLowerCase().includes(term)));
  const choices = [...(term ? [] : [{ slug: '', title: words.all }]), ...shown.map((item) => ({ slug: item.slug, title: item[language] }))];
  return <View style={[s.page, { backgroundColor: p.surface }]}>
    <View style={[s.bar, { borderColor: p.line }]}>
      {onBack && <Pressable accessibilityLabel={words.back} accessibilityRole="button" onPress={onBack} style={s.back}><Icon name="chevron-left" color={p.text} /></Pressable>}
      <Text accessibilityRole="header" style={[s.barTitle, { color: p.text }]}>{words.location}</Text>
    </View>
    <View style={s.districtTop}>
      <View style={s.region}><Icon name="map-pin" size={18} color={p.red} /><Text style={[s.regionName, { color: p.text }]}>{words.state}</Text></View>
      <View style={[s.search, { backgroundColor: p.bg, borderColor: p.line }]}>
        <Icon name="search" size={17} color={p.muted} />
        <TextInput value={search} onChangeText={setSearch} accessibilityLabel={words.search} placeholder={words.search}
          placeholderTextColor={p.muted} style={[s.input, { color: p.text }]} />
      </View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.districtList}>
      {choices.map((option) => {
        const active = option.slug === (choice ?? '');
        return <Pressable key={option.slug} accessibilityRole="radio" accessibilityState={{ checked: active }}
          onPress={() => setChoice(option.slug || undefined)} style={[s.location, { borderColor: p.line }]}>
          <Icon name={option.slug ? 'map-pin' : 'map'} color={active ? p.red : p.muted} size={17} />
          <Text style={[s.languageText, { color: p.text }]}>{option.title}</Text>
          <View style={s.trailing}><Icon name={active ? 'check-circle' : 'circle'} color={active ? p.red : p.line} size={19} /></View>
        </Pressable>;
      })}
      {loading && <ActivityIndicator color={p.red} style={s.notice} />}
      {failed && <View style={s.notice}><Text style={{ color: p.muted }}>{words.error}</Text>
        {onRetry && <Pressable onPress={onRetry} accessibilityRole="button" style={s.skip}><Text style={{ color: p.red }}>{words.retry}</Text></Pressable>}
      </View>}
      {!loading && !failed && !shown.length && <Text style={[s.notice, { color: p.muted }]}>{words.empty}</Text>}
    </ScrollView>
    <View style={s.footer}>
      <ContinueButton title={words.next} onPress={() => onContinue(choice)} />
      <Pressable accessibilityRole="button" style={s.skip} onPress={() => onContinue(undefined)}><Text style={{ color: p.muted }}>{words.later}</Text></Pressable>
      <Steps step={2} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1 }, splash: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#8a0506' },
  splashImage: { position: 'absolute', bottom: 0, width: '100%', height: '43%' },
  splashOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(102,0,0,.20)' },
  splashLockup: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 80 }, splashTitle: { marginTop: 12, color: '#fff', fontSize: 31, fontWeight: '900', textAlign: 'center' },
  splashName: { color: '#fff', fontSize: 19, fontWeight: '700' }, tagline: { marginTop: 16, color: '#ffcc35', fontWeight: '700', textAlign: 'center' },
  splashTagline: { color: '#fff', marginTop: 3 }, spinner: { position: 'absolute', bottom: 28 },
  languageBody: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center', paddingVertical: 32 },
  wordmark: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 38 },
  brandTelugu: { fontWeight: '900', fontSize: 23 }, brandEnglish: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' }, subtitle: { textAlign: 'center', marginTop: 3, fontSize: 14 },
  languageCards: { gap: 10, marginTop: 28 }, card: { minHeight: 54, paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 11 },
  glyph: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  glyphText: { fontSize: 14, fontWeight: '800' }, languageText: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  trailing: { marginLeft: 'auto' }, footer: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 12 },
  cta: { backgroundColor: '#ac0809', minHeight: 48, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11 },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '700' }, steps: { flexDirection: 'row', gap: 5, justifyContent: 'center', padding: 9 },
  dot: { width: 6, height: 6, backgroundColor: '#bbb', borderRadius: 3 }, currentDot: { width: 14, backgroundColor: '#ac0809' },
  bar: { minHeight: 50, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 44 },
  barTitle: { textAlign: 'center', fontWeight: '800', fontSize: 18 }, back: { position: 'absolute', left: 3, padding: 12, zIndex: 1 },
  districtTop: { paddingHorizontal: 16, paddingTop: 16, gap: 12 }, region: { flexDirection: 'row', alignItems: 'center', gap: 6 }, regionName: { fontWeight: '700' },
  search: { borderWidth: 1, borderRadius: 10, minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 12 }, input: { flex: 1, paddingVertical: 9 },
  districtList: { paddingHorizontal: 16, paddingBottom: 12 }, location: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  notice: { padding: 12, textAlign: 'center', alignItems: 'center' }, skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
