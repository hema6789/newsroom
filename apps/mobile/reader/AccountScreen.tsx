import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import type { Language } from '@jagruthi/shared';
import { useRef, useState, type ReactNode } from 'react';
import {
  Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, usePalette } from '../ui/visual';
import { useReaderAccount } from './account';
import { useReaderAppearance } from './appearance';
import { readerClient } from './client';
import { useAppSettings } from './settings';
import { BrandSplash, LanguageSelection, languages } from './ReaderSetup';

const strings = {
  te: { account: 'నా ఖాతా', settings: 'సెట్టింగ్స్', guest: 'అతిథి పాఠకులు', saved: 'బుక్‌మార్క్స్', alerts: 'నోటిఫికేషన్లు', language: 'భాష', district: 'ప్రాంతం', region: 'రాయలసీమ', dark: 'డార్క్ మోడ్', size: 'అక్షరాల పరిమాణం', data: 'డేటా ఆదా', cache: 'వార్తల కాష్ తొలగించండి', cleared: 'కాష్ తొలగించబడింది', about: 'యాప్ గురించి', contact: 'సంప్రదించండి', privacy: 'గోప్యతా విధానం', terms: 'వినియోగ నిబంధనలు', version: 'యాప్ వెర్షన్', signIn: 'సైన్ ఇన్', signOut: 'లాగ్ అవుట్', create: 'ఖాతాను సృష్టించండి', email: 'ఇమెయిల్', password: 'పాస్‌వర్డ్', name: 'పేరు', edit: 'పేరు మార్చండి', save: 'సేవ్ చేయండి', back: 'వెనుకకు', wait: 'వేచి ఉండండి…', failed: 'పూర్తి కాలేదు. వివరాలను తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.', confirm: 'ఖాతాను నిర్ధారించడానికి మీ ఇమెయిల్ చూడండి.', text: 'రాయలసీమ జిల్లాల వార్తలను తెలుగు, ఇంగ్లీష్, హిందీలో చదవండి. వార్తలో సవరణ అవసరమైతే కథనం చివర ఉన్న నివేదిక ఎంపికను ఉపయోగించండి.', sizeLabel: 'వార్తల్లో అక్షరాల పరిమాణం', appearance: 'పఠన ప్రాధాన్యతలు' },
  en: { account: 'My account', settings: 'Settings', guest: 'Guest reader', saved: 'Bookmarks', alerts: 'Notifications', language: 'Language', district: 'Location', region: 'Rayalaseema', dark: 'Dark mode', size: 'Text size', data: 'Data saver', cache: 'Clear news cache', cleared: 'News cache cleared', about: 'About the app', contact: 'Contact us', privacy: 'Privacy policy', terms: 'Terms of use', version: 'App version', signIn: 'Sign in', signOut: 'Sign out', create: 'Create account', email: 'Email', password: 'Password', name: 'Name', edit: 'Edit name', save: 'Save', back: 'Back', wait: 'Please wait…', failed: 'Could not complete this action. Check the details and try again.', confirm: 'Check your email to confirm your account.', text: 'Read district news from Rayalaseema in Telugu, English and Hindi. To request an editorial correction, open the story and choose Report incorrect news.', sizeLabel: 'Article text size', appearance: 'Reading preferences' },
  hi: { account: 'मेरा खाता', settings: 'सेटिंग्स', guest: 'अतिथि पाठक', saved: 'बुकमार्क', alerts: 'सूचनाएँ', language: 'भाषा', district: 'स्थान', region: 'रायलसीमा', dark: 'डार्क मोड', size: 'अक्षर आकार', data: 'डेटा बचत', cache: 'समाचार कैश साफ़ करें', cleared: 'समाचार कैश साफ़ हो गया', about: 'ऐप के बारे में', contact: 'संपर्क करें', privacy: 'गोपनीयता नीति', terms: 'उपयोग की शर्तें', version: 'ऐप संस्करण', signIn: 'साइन इन करें', signOut: 'साइन आउट', create: 'खाता बनाएँ', email: 'ईमेल', password: 'पासवर्ड', name: 'नाम', edit: 'नाम बदलें', save: 'सहेजें', back: 'वापस', wait: 'कृपया प्रतीक्षा करें…', failed: 'कार्रवाई पूरी नहीं हुई। विवरण जाँचें और फिर प्रयास करें।', confirm: 'खाते की पुष्टि के लिए अपना ईमेल देखें।', text: 'रायलसीमा के ज़िलों की खबरें तेलुगु, अंग्रेज़ी और हिन्दी में पढ़ें। किसी खबर में सुधार के लिए लेख के अंत में गलत समाचार की रिपोर्ट करें चुनें।', sizeLabel: 'समाचार का अक्षर आकार', appearance: 'पढ़ने की प्राथमिकताएँ' },
} as const;

const recovery = {
  te: { forgot: 'పాస్‌వర్డ్ మర్చిపోయారా?', reset: 'పాస్‌వర్డ్ రీసెట్', sendCode: 'రీసెట్ కోడ్ పంపండి', code: 'ఇమెయిల్‌లో వచ్చిన కోడ్', newPassword: 'కొత్త పాస్‌వర్డ్', update: 'పాస్‌వర్డ్ మార్చండి', codeSent: 'ఈ ఇమెయిల్‌తో ఖాతా ఉంటే, మీకు కోడ్ పంపాము.', updated: 'పాస్‌వర్డ్ మార్చబడింది.', remove: 'ఖాతాను తొలగించండి', removeWarning: 'మీ ఖాతా, సమకాలీకరించిన బుక్‌మార్క్స్, ప్రాధాన్యతలు శాశ్వతంగా తొలగించబడతాయి. దీన్ని తిరిగి పొందలేరు.', cancel: 'రద్దు చేయండి', removed: 'మీ ఖాతా తొలగించబడింది.' },
  en: { forgot: 'Forgot password?', reset: 'Reset password', sendCode: 'Send reset code', code: 'Code from the email', newPassword: 'New password', update: 'Update password', codeSent: 'If an account exists for this email, we have sent it a code.', updated: 'Your password has been updated.', remove: 'Delete account', removeWarning: 'This permanently deletes your account and its synced bookmarks and preferences. It cannot be undone.', cancel: 'Cancel', removed: 'Your account has been deleted.' },
  hi: { forgot: 'पासवर्ड भूल गए?', reset: 'पासवर्ड रीसेट', sendCode: 'रीसेट कोड भेजें', code: 'ईमेल में मिला कोड', newPassword: 'नया पासवर्ड', update: 'पासवर्ड बदलें', codeSent: 'अगर इस ईमेल से कोई खाता है, तो हमने उस पर कोड भेज दिया है।', updated: 'आपका पासवर्ड बदल दिया गया है।', remove: 'खाता हटाएँ', removeWarning: 'आपका खाता और उसके सिंक किए गए बुकमार्क व प्राथमिकताएँ हमेशा के लिए हट जाएँगी। इसे वापस नहीं लाया जा सकता।', cancel: 'रद्द करें', removed: 'आपका खाता हटा दिया गया है।' },
} as const;

type Props = { language: Language; districtLabel?: string; onLanguage: (language: Language) => void;
  onDistrict: () => void; onSaved: () => void; onNotifications: () => void };
type Page = 'settings' | 'language' | 'login' | 'register' | 'name' | 'about' | 'reset' | 'resetCode';
const parentPage: Partial<Record<Page, Page>> = { language: 'settings', reset: 'login', resetCode: 'reset' };

function MenuRow({ icon, label, value, control, onPress }: {
  icon: string; label: string; value?: string; control?: ReactNode; onPress?: () => void;
}) {
  const p = usePalette();
  const content = <>
    <Icon name={icon} color={p.text} size={18} /><Text style={[s.rowLabel, { color: p.text }]}>{label}</Text>
    {value && <Text numberOfLines={2} style={[s.rowValue, { color: p.muted }]}>{value}</Text>}
    {control ?? (onPress && <Icon name="chevron-right" color={p.muted} size={17} />)}
  </>;
  const style = [s.row, { borderColor: p.line }];
  return onPress ? <Pressable accessibilityRole="button" style={style} onPress={onPress}>{content}</Pressable>
    : <View style={style}>{content}</View>;
}

export function AccountScreen({ language, districtLabel, onLanguage, onDistrict, onSaved, onNotifications }: Props) {
  const p = usePalette();
  const prefs = useReaderAppearance();
  const { user, ready, bookmarkIds } = useReaderAccount();
  const queries = useQueryClient();
  const settings = useAppSettings();
  const c = { ...strings[language], ...recovery[language] };
  const [page, setPage] = useState<Page>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const showDistrictAfterDismiss = useRef(false);
  const displayName = typeof user?.user_metadata?.display_name === 'string' && user.user_metadata.display_name.trim()
    ? user.user_metadata.display_name.trim() : user?.email?.split('@')[0] ?? c.guest;

  function open(next?: Page) {
    setFeedback('');
    setPassword('');
    setCode('');
    if (next === 'name') setName(displayName);
    setPage(next);
  }
  function goBack() { open(page && parentPage[page]); }
  async function accountAction(action: 'login' | 'register' | 'name' | 'logout' | 'reset' | 'resetCode' | 'delete') {
    if (pending.current) return;
    if (!readerClient) { setFeedback(c.failed); return; }
    pending.current = true; setBusy(true); setFeedback('');
    try {
      if (action === 'logout') {
        const result = await readerClient.auth.signOut({ scope: 'local' });
        if (result.error) throw result.error;
      } else if (action === 'name') {
        const result = await readerClient.auth.updateUser({ data: { display_name: name.trim() } });
        if (result.error) throw result.error;
      } else if (action === 'reset') {
        const result = await readerClient.auth.resetPasswordForEmail(email.trim());
        if (result.error) throw result.error;
        setPassword(''); setCode(''); setPage('resetCode'); setFeedback(c.codeSent);
        return;
      } else if (action === 'resetCode') {
        const verified = await readerClient.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
        if (verified.error) throw verified.error;
        const updated = await readerClient.auth.updateUser({ password });
        if (updated.error) throw updated.error;
        open(); setFeedback(c.updated);
        return;
      } else if (action === 'delete') {
        const result = await readerClient.rpc('delete_reader_account');
        if (result.error) throw result.error;
        // The user no longer exists on the server, so only the local session needs clearing.
        await readerClient.auth.signOut({ scope: 'local' }).catch(() => {});
        open(); setFeedback(c.removed);
        return;
      } else {
        const credentials = { email: email.trim(), password };
        const result = action === 'login' ? await readerClient.auth.signInWithPassword(credentials)
          : await readerClient.auth.signUp(credentials);
        if (result.error) throw result.error;
        if (!result.data.session && action === 'register') { setFeedback(c.confirm); setPassword(''); return; }
      }
      open();
    } catch { setFeedback(c.failed); }
    finally { pending.current = false; setBusy(false); }
  }
  function confirmDelete() {
    Alert.alert(c.remove, c.removeWarning, [
      { text: c.cancel, style: 'cancel' },
      { text: c.remove, style: 'destructive', onPress: () => void accountAction('delete') },
    ]);
  }
  function external(url: string) { void Linking.openURL(url).catch(() => Alert.alert(c.failed)); }
  function clearNewsCache() {
    queries.removeQueries({ type: 'inactive', predicate: (q) => ['news-pages', 'short-news', 'article-detail', 'cover-url', 'sponsors', 'reader-taxonomy', 'notifications', 'saved-reader-stories', 'related'].includes(String(q.queryKey[0])) });
    setFeedback(c.cleared);
  }
  // Newsroom settings take precedence; build-time values are the fallback.
  const contact = settings.contactEmail ?? process.env.EXPO_PUBLIC_CONTACT_EMAIL;
  const privacy = settings.privacyUrl ?? process.env.EXPO_PUBLIC_PRIVACY_URL;
  const terms = settings.termsUrl ?? process.env.EXPO_PUBLIC_TERMS_URL;
  const buttonText = page === 'register' ? c.create : page === 'name' ? c.save
    : page === 'reset' ? c.sendCode : page === 'resetCode' ? c.update : c.signIn;
  const emailValid = email.trim().includes('@');
  const formValid = page === 'name' ? Boolean(name.trim())
    : page === 'reset' ? emailValid
    : page === 'resetCode' ? /^\d{6,10}$/.test(code.trim()) && password.length >= 6
    : emailValid && (page === 'register' ? password.length >= 6 : password.length > 0);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const feedbackView = feedback ? <Text accessibilityLiveRegion="polite" style={[s.feedback, { color: p.text }]}>{feedback}</Text> : null;
  const title = page === 'about' ? c.about : page === 'settings' ? c.settings : page === 'name' ? c.edit
    : page === 'reset' || page === 'resetCode' ? c.reset : buttonText;
  function switchFor(label: string, value: boolean, onValueChange: (value: boolean) => void) {
    return <Switch accessibilityLabel={label} disabled={!prefs.ready} value={value}
      onValueChange={onValueChange} thumbColor="#fff" trackColor={{ true: '#a60808', false: '#c9c4c1' }} />;
  }

  if (!ready) return <BrandSplash />;
  return <View style={[s.page, { backgroundColor: p.bg }]}>
    <View style={[s.bar, { borderColor: p.line }]}><Text accessibilityRole="header" style={[s.barTitle, { color: p.text }]}>{c.account}</Text></View>
    <ScrollView contentContainerStyle={s.body}>
      <View style={s.identity}>
        <View style={[s.avatar, { backgroundColor: p.tint }]}>{user ? <Text style={[s.initial, { color: p.red }]}>{displayName.charAt(0).toUpperCase()}</Text>
          : <Icon name="user" size={26} color={p.red} />}</View>
        <View style={s.nameBlock}><Text style={[s.name, { color: p.text }]}>{displayName}</Text>
          {user?.email && <Text style={{ color: p.muted }}>{user.email}</Text>}</View>
        {user && <Pressable accessibilityLabel={c.edit} accessibilityRole="button" style={s.smallButton} onPress={() => open('name')}><Icon name="edit-2" size={17} color={p.text} /></Pressable>}
      </View>
      <MenuRow icon="bookmark" label={c.saved} value={String(bookmarkIds.length)} onPress={onSaved} />
      <MenuRow icon="bell" label={c.alerts} onPress={onNotifications} />
      <MenuRow icon="settings" label={c.settings} onPress={() => open('settings')} />
      <MenuRow icon="info" label={c.about} onPress={() => open('about')} />
      {contact && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) && <MenuRow icon="mail" label={c.contact} onPress={() => external('mailto:' + contact)} />}
      <Pressable accessibilityRole="button" disabled={busy} style={[s.authButton, { borderColor: p.red }]}
        onPress={() => user ? void accountAction('logout') : open('login')}>
        <Icon name={user ? 'log-out' : 'log-in'} size={16} color={p.red} /><Text style={[s.strong, { color: p.red }]}>{user ? c.signOut : c.signIn}</Text>
      </Pressable>
      {!page && feedbackView}
    </ScrollView>
    <Modal visible={!!page} animationType="slide" onRequestClose={goBack} onDismiss={() => {
      if (showDistrictAfterDismiss.current) {
        showDistrictAfterDismiss.current = false;
        onDistrict();
      }
    }}>
      <SafeAreaView style={[s.page, { backgroundColor: p.bg }]}>
        {page === 'language' ? <>
          <Pressable accessibilityLabel={c.back} accessibilityRole="button" onPress={goBack} style={s.smallButton}><Icon name="chevron-left" color={p.text} /></Pressable>
          <LanguageSelection initial={language} onContinue={(result) => { onLanguage(result); open('settings'); }} />
        </> : <>
          <View style={[s.bar, { borderColor: p.line }]}>
            <Pressable accessibilityLabel={c.back} accessibilityRole="button" onPress={goBack} style={s.back}><Icon name="chevron-left" color={p.text} /></Pressable>
            <Text accessibilityRole="header" style={[s.barTitle, { color: p.text }]}>{title}</Text>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.page}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
              {page === 'settings' ? <>
                <MenuRow icon="globe" label={c.language} value={languages.find((l) => l.code === language)?.name} onPress={() => open('language')} />
                <MenuRow icon="map-pin" label={c.district} value={districtLabel || c.region} onPress={() => {
                  showDistrictAfterDismiss.current = Platform.OS === 'ios';
                  open();
                  if (Platform.OS !== 'ios') onDistrict();
                }} />
                <MenuRow icon="bell" label={c.alerts} control={switchFor(c.alerts, prefs.notifications, prefs.setNotifications)} />
                <MenuRow icon="moon" label={c.dark} control={switchFor(c.dark, prefs.dark, (dark) => prefs.setTheme(dark ? 'dark' : 'light'))} />
                <MenuRow icon="type" label={c.size} control={<View style={s.sizes}>{[16,18,20].map((v, i) => <Pressable key={v} accessibilityRole="button"
                  accessibilityState={{ selected: prefs.fontSize === v }} accessibilityLabel={c.sizeLabel + ' ' + v} onPress={() => prefs.setFontSize(v)}
                  style={[s.size, { backgroundColor: v === prefs.fontSize ? p.tint : p.bg }]}><Text style={[s.strong, { color: p.text }]}>{['A−','A','A+'][i]}</Text></Pressable>)}</View>} />
                <MenuRow icon="download-cloud" label={c.data} control={switchFor(c.data, prefs.dataSaver, prefs.setDataSaver)} />
                <MenuRow icon="trash-2" label={c.cache} onPress={clearNewsCache} />
                {privacy?.startsWith('https://') && <MenuRow icon="shield" label={c.privacy} onPress={() => external(privacy)} />}
                {terms?.startsWith('https://') && <MenuRow icon="file-text" label={c.terms} onPress={() => external(terms)} />}
                <MenuRow icon="info" label={c.version} value={version} />
                {user && <MenuRow icon="user-x" label={c.remove} onPress={confirmDelete} />}
                {prefs.saveError && <Text accessibilityRole="alert" style={{ color: p.red }}>{c.failed}</Text>}
              </> : page === 'about' ? <View style={s.about}>
                <Text style={[s.name, { color: p.red }]}>రాయలసీమ జాగృతి</Text>
                <Text style={[s.strong, { color: p.text }]}>Rayalaseema Jagruthi</Text>
                <Text style={[s.aboutText, { color: p.text }]}>{c.text}</Text>
              </View> : page && <View style={s.form}>
                {page === 'name' ? <><Text style={{ color: p.text }}>{c.name}</Text>
                  <TextInput accessibilityLabel={c.name} maxLength={60} value={name} onChangeText={setName} autoComplete="name"
                    style={[s.input, { borderColor: p.line, color: p.text }]} /></> : page === 'resetCode' ? <>
                  <Text style={{ color: p.text }}>{c.code}</Text>
                  <TextInput accessibilityLabel={c.code} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                    maxLength={10} value={code} onChangeText={setCode} style={[s.input, { borderColor: p.line, color: p.text }]} />
                  <Text style={{ color: p.text }}>{c.newPassword}</Text>
                  <TextInput accessibilityLabel={c.newPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password"
                    value={password} onChangeText={setPassword} style={[s.input, { borderColor: p.line, color: p.text }]} />
                </> : <>
                  <Text style={{ color: p.text }}>{c.email}</Text>
                  <TextInput accessibilityLabel={c.email} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
                    value={email} onChangeText={setEmail} style={[s.input, { borderColor: p.line, color: p.text }]} />
                  {page !== 'reset' && <>
                    <Text style={{ color: p.text }}>{c.password}</Text>
                    <TextInput accessibilityLabel={c.password} secureTextEntry autoCapitalize="none" autoComplete={page === 'register' ? 'new-password' : 'current-password'}
                      value={password} onChangeText={setPassword} style={[s.input, { borderColor: p.line, color: p.text }]} />
                  </>}
                </>}
                <Pressable accessibilityRole="button" disabled={!formValid || busy} style={[s.primary, (!formValid || busy) && s.disabled]}
                  onPress={() => void accountAction(page === 'register' || page === 'name' || page === 'reset' || page === 'resetCode' ? page : 'login')}>
                  <Text style={[s.strong, { color: '#fff' }]}>{busy ? c.wait : buttonText}</Text>
                </Pressable>
                {page === 'login' && <Pressable accessibilityRole="button" style={s.smallButton} onPress={() => open('reset')}>
                  <Text style={[s.strong, { color: p.red }]}>{c.forgot}</Text></Pressable>}
                {(page === 'login' || page === 'register') && <Pressable accessibilityRole="button" style={s.smallButton} onPress={() => open(page === 'login' ? 'register' : 'login')}>
                  <Text style={[s.strong, { color: p.red }]}>{page === 'login' ? c.create : c.signIn}</Text></Pressable>}
              </View>}
              {feedbackView}
            </ScrollView>
          </KeyboardAvoidingView>
        </>}
      </SafeAreaView>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1 }, bar: { minHeight: 50, justifyContent: 'center', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 48 },
  barTitle: { fontSize: 19, fontWeight: '800', textAlign: 'center' }, back: { position: 'absolute', left: 2, padding: 12 }, body: { paddingHorizontal: 18, paddingBottom: 18 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 24 }, avatar: { width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center' },
  initial: { fontSize: 24, fontWeight: '800' }, nameBlock: { flex: 1, gap: 4 }, name: { fontSize: 20, fontWeight: '800' },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 52, flexDirection: 'row', paddingVertical: 5, gap: 10, alignItems: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600' }, rowValue: { maxWidth: '42%', textAlign: 'right', fontSize: 14 },
  smallButton: { alignSelf: 'flex-start', minWidth: 44, minHeight: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  authButton: { borderWidth: 1, minHeight: 44, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'center', marginTop: 32, borderRadius: 8 },
  strong: { fontWeight: '700' }, sizes: { flexDirection: 'row', gap: 2 }, size: { minWidth: 38, minHeight: 44, borderRadius: 5, justifyContent: 'center', alignItems: 'center' },
  feedback: { marginVertical: 12, textAlign: 'center' }, about: { paddingVertical: 25, gap: 8 }, aboutText: { fontSize: 16, lineHeight: 24 },
  form: { gap: 9, paddingVertical: 22 }, input: { borderWidth: 1, borderRadius: 9, minHeight: 46, paddingHorizontal: 12, fontSize: 16 },
  primary: { backgroundColor: '#a60808', alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: 8, marginTop: 8 }, disabled: { opacity: 0.5 },
});
