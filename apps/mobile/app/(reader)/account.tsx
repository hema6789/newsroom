import { useState } from 'react';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReaderAccount } from '../../reader/account';
import { AccountScreen } from '../../reader/AccountScreen';
import { DistrictModal } from '../../ui/Controls';
import { useTaxonomy } from '../../ui/newsData';
import { usePalette } from '../../ui/visual';

export default function AccountTab() {
  const account = useReaderAccount();
  const language = account.language ?? 'te';
  const [locationOpen, setLocationOpen] = useState(false);
  const taxonomy = useTaxonomy();
  const colors = usePalette();
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
    <AccountScreen language={language} districtLabel={taxonomy.data?.districts.find((d) => d.slug === account.district)?.[language]}
      onLanguage={account.setLanguage} onDistrict={() => setLocationOpen(true)}
      onSaved={() => router.navigate('/saved')}
      onNotifications={() => router.push({ pathname: '/notifications', params: { language, district: account.district } })} />
    <DistrictModal visible={locationOpen} close={() => setLocationOpen(false)} language={language}
      district={account.district} choose={account.setDistrict} />
  </SafeAreaView>;
}
