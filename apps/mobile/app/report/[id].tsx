import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { languageSchema } from '@jagruthi/shared';
import { ArticleCover, publicApi, usePublishedStory } from '../../reader/presentation';
import { useReaderAppearance } from '../../reader/appearance';
import { Icon, usePalette } from '../../ui/visual';

const issues = ['incorrect', 'source', 'outdated', 'other'] as const;
type Issue = typeof issues[number];
const copy = {
  te: { type: 'సమస్య రకం', confirm: 'నేను ఇచ్చిన వివరాలు నా అవగాహన మేరకు సరైనవి.', done: 'కథనానికి తిరిగి వెళ్లండి' },
  hi: { type: 'समस्या का प्रकार', confirm: 'मेरी जानकारी के अनुसार ये विवरण सही हैं।', done: 'लेख पर वापस जाएँ' },
  en: { type: 'Type of issue', confirm: 'These details are accurate to the best of my knowledge.', done: 'Return to article' },
};

export default function ReportNews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const labels = copy[languageSchema.safeParse(i18n.language).data ?? 'te'];
  const colors = usePalette();
  const { dataSaver } = useReaderAppearance();
  const article = usePublishedStory(id);
  const [issue, setIssue] = useState<Issue>('incorrect');
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [sent, setSent] = useState(false);
  const valid = detail.trim().length >= 10 && detail.length <= 500 && confirmed && !!article.data;

  async function report() {
    if (busy || sent || !valid) return;
    setBusy(true);
    setFeedback('');
    try {
      const { origin, apikey } = publicApi();
      const response = await fetch(origin + '/rest/v1/rpc/submit_reader_report', {
        method: 'POST', headers: { apikey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_id: id, p_issue: issue, p_detail: detail.trim() }),
      });
      if (!response.ok) throw new Error('Report rejected');
      setSent(true);
    } catch {
      setFeedback(t('reportError'));
    } finally { setBusy(false); }
  }

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.bg }]}>
    <Stack.Screen options={{ headerShown: true, title: t('reportNews'), headerTitleAlign: 'center', headerTintColor: colors.text,
      headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false, headerTitleStyle: { fontSize: 16 }, headerStyle: { backgroundColor: colors.bg } }} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.warning}><Icon name={sent ? 'check' : 'alert-circle'} size={28} color="#502d00" /></View>
        <Text accessibilityLiveRegion="polite" style={[styles.prompt, { color: colors.text }]}>{t(sent ? 'reportSent' : 'reportPrompt')}</Text>
        {sent ? <Pressable accessibilityRole="button" style={styles.submit}
          onPress={() => { if (router.canGoBack()) router.back(); else router.replace({ pathname: '/article/[id]', params: { id } }); }}>
          <Text style={styles.submitText}>{labels.done}</Text>
        </Pressable> : article.isPending ? <ActivityIndicator color={colors.red} accessibilityLabel={t('loading')} />
          : !article.data ? <View style={styles.field}><Text style={{ color: colors.text }}>{t(article.isError ? 'error' : 'articleUnavailable')}</Text>
            {article.isError && <Pressable accessibilityRole="button" onPress={() => void article.refetch()}><Text style={{ color: colors.red }}>{t('retry')}</Text></Pressable>}</View>
            : <>
              <View style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                {!dataSaver && <ArticleCover path={article.data.cover_path} style={styles.thumb} />}
                <View style={styles.copy}>
                  {article.data.is_demo && <Text style={[styles.hint, { color: colors.red }]}>{t('demo')}</Text>}
                  <Text numberOfLines={3} style={[styles.label, { color: colors.text }]}>{article.data.title}</Text>
                </View>
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>{labels.type}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={labels.type + ', ' + t('issue_' + issue)}
                  accessibilityState={{ expanded }} style={[styles.selector, { borderColor: colors.line }]} onPress={() => setExpanded(!expanded)}>
                  <Text style={{ color: colors.text }}>{t('issue_' + issue)}</Text>
                  <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
                </Pressable>
                {expanded && issues.map((type) => <Pressable key={type} accessibilityRole="radio"
                  accessibilityState={{ checked: issue === type }} style={[styles.selector, { borderColor: colors.line }]}
                  onPress={() => { setIssue(type); setExpanded(false); }}>
                  <Text style={{ color: colors.text }}>{t('issue_' + type)}</Text>
                  {type === issue && <Icon name="check" size={18} color={colors.red} />}
                </Pressable>)}
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>{t('reportDetails')}</Text>
                <TextInput multiline textAlignVertical="top" maxLength={500} value={detail} onChangeText={setDetail} accessibilityLabel={t('reportDetails')}
                  style={[styles.input, { color: colors.text, borderColor: colors.line }]} placeholder={t('reportValidation')} placeholderTextColor={colors.muted} />
                <Text style={[styles.counter, { color: colors.muted }]}>{detail.length}/500</Text>
              </View>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }} onPress={() => setConfirmed(!confirmed)} style={styles.confirm}>
                <View style={[styles.checkbox, { backgroundColor: confirmed ? '#a60808' : colors.bg, borderColor: confirmed ? '#a60808' : colors.muted }]}>
                  {confirmed && <Icon name="check" size={15} color="#fff" />}
                </View>
                <Text style={[styles.copy, { color: colors.text }]}>{labels.confirm}</Text>
              </Pressable>
              {!!feedback && <Text accessibilityLiveRegion="polite" style={{ color: colors.red }}>{feedback}</Text>}
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: !valid || busy, busy }} disabled={!valid || busy}
                style={[styles.submit, (!valid || busy) && styles.disabled]} onPress={() => void report()}>
                <Icon name="send" size={18} color="#fff" />
                <Text style={styles.submitText}>{t(busy ? 'loading' : 'sendReport')}</Text>
              </Pressable>
            </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28, gap: 16 },
  warning: { width: 52, height: 52, backgroundColor: '#ffbf00', borderRadius: 26, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  prompt: { textAlign: 'center', fontSize: 15, lineHeight: 22 },
  preview: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, padding: 8, flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 83, height: 59, borderRadius: 6 }, copy: { flex: 1, gap: 2 }, hint: { fontSize: 12 }, label: { fontWeight: '700', fontSize: 15 }, field: { gap: 6 },
  selector: { minHeight: 46, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: { borderWidth: 1, borderRadius: 8, padding: 12, minHeight: 116 }, counter: { textAlign: 'right', fontSize: 12 },
  confirm: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }, checkbox: { width: 22, height: 22, borderRadius: 4, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  submit: { minHeight: 48, backgroundColor: '#a60808', paddingHorizontal: 12, borderRadius: 9, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  disabled: { opacity: 0.5 }, submitText: { color: '#fff', fontWeight: '700' },
});
