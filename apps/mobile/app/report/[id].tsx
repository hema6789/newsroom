import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand, feedItemSchema } from '@jagruthi/shared';

const issues = ['incorrect', 'source', 'outdated', 'other'] as const;
type Issue = typeof issues[number];

export default function ReportNews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const [issue, setIssue] = useState<Issue>('incorrect');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [sent, setSent] = useState(false);
  const dark = useColorScheme() === 'dark';
  const foreground = dark ? brand.white : brand.charcoal;

  async function report() {
    if (busy || sent) return;
    const valid = feedItemSchema.shape.id.safeParse(id);
    if (!valid.success || detail.trim().length < 10 || detail.trim().length > 500) {
      setFeedback(t('reportValidation'));
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
      const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!origin || !key) throw new Error('Missing reader configuration');
      const response = await fetch(`${origin}/rest/v1/rpc/submit_reader_report`, {
        method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_id: valid.data, p_issue: issue, p_detail: detail.trim() }),
      });
      if (!response.ok) throw new Error('Report was rejected');
      setSent(true);
      setFeedback(t('reportSent'));
    } catch {
      setFeedback(t('reportError'));
    } finally {
      setBusy(false);
    }
  }

  return <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: dark ? '#221c1e' : '#fffaf4' }}>
    <Stack.Screen options={{ headerShown: true, title: t('reportNews'), headerTintColor: brand.white,
      headerStyle: { backgroundColor: brand.red } }} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {!sent && <>
        <Text style={{ color: foreground }}>{t('reportPrompt')}</Text>
        <View style={styles.choices}>{issues.map((type) =>
          <Pressable key={type} accessibilityRole="radio" accessibilityState={{ checked: issue === type }}
            style={[styles.choice, issue === type && styles.selected]} onPress={() => setIssue(type)}>
            <Text style={{ color: issue === type ? brand.charcoal : foreground }}>{t(`issue_${type}`)}</Text>
          </Pressable>)}</View>
        <TextInput style={[styles.input, { color: foreground }]} value={detail} onChangeText={setDetail}
          accessibilityLabel={t('reportDetails')} placeholder={t('reportDetails')} placeholderTextColor={dark ? '#deccd1' : '#675a5b'}
          multiline maxLength={500} />
        <Pressable accessibilityRole="button" disabled={busy} style={styles.submit} onPress={() => void report()}>
          <Text style={{ color: brand.white, textAlign: 'center', fontWeight: '700' }}>{t(busy ? 'loading' : 'sendReport')}</Text>
        </Pressable>
      </>}
      {feedback && <Text accessibilityLiveRegion="polite" style={{ color: foreground }}>{feedback}</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderColor: '#b79a99', borderWidth: 1, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 12 },
  selected: { backgroundColor: brand.gold, borderColor: brand.gold },
  input: { borderColor: '#b79a99', borderWidth: 1, borderRadius: 8, padding: 12, minHeight: 135, textAlignVertical: 'top' },
  submit: { backgroundColor: brand.red, padding: 12, borderRadius: 8 },
});
