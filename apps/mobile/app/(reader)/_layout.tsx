import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandSplash, LanguageSelection, DistrictSelection } from '../../reader/ReaderSetup';
import { useReaderAccount } from '../../reader/account';
import { useTaxonomy } from '../../ui/newsData';
import { labels, tabs, tabIcons } from '../../ui/labels';
import { Icon, usePalette } from '../../ui/visual';

export default function ReaderTabs() {
  const account = useReaderAccount();
  const colors = usePalette();
  const [finished, setFinished] = useState<boolean>();
  const taxonomy = useTaxonomy(Boolean(account.language));
  useEffect(() => {
    AsyncStorage.getItem('reader-setup-complete').then(value => setFinished(value === '1')).catch(() => setFinished(false));
  }, []);
  if (!account.ready || finished === undefined) return <BrandSplash />;
  if (!account.language || (!account.district && !finished)) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {!account.language ? <LanguageSelection onContinue={account.setLanguage} /> :
        <DistrictSelection language={account.language} options={taxonomy.data?.districts ?? []}
          loading={taxonomy.isPending} failed={taxonomy.isError} onRetry={() => void taxonomy.refetch()}
          onContinue={district => {
            account.setDistrict(district);
            setFinished(true);
            void AsyncStorage.setItem('reader-setup-complete', '1').catch(() => {});
          }} />}
    </SafeAreaView>;
  }
  const words = labels[account.language];
  return <Tabs backBehavior="history" screenOptions={{
    headerShown: false, tabBarHideOnKeyboard: true, tabBarLabelPosition: 'below-icon',
    tabBarActiveTintColor: colors.red, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
    tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
    sceneStyle: { backgroundColor: colors.bg },
  }}>
    {tabs.map(name => <Tabs.Screen key={name} name={name} options={{ title: words[name],
      tabBarIcon: ({ color }) => <Icon name={tabIcons[name]} size={21} color={typeof color === 'string' ? color : colors.muted} />,
    }} />)}
  </Tabs>;
}
