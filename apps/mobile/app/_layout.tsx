import i18n from '@jagruthi/locales';
import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ReaderAccountProvider, useReaderAccount } from '../reader/account';
import { ReaderAppearanceProvider } from '../reader/appearance';

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});

function ReaderStack() {
  const { language } = useReaderAccount();
  useEffect(() => { if (language) void i18n.changeLanguage(language); }, [language]);
  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function Layout() {
  return <QueryClientProvider client={client}>
    <ReaderAppearanceProvider><ReaderAccountProvider>
      <ReaderStack />
    </ReaderAccountProvider></ReaderAppearanceProvider>
  </QueryClientProvider>;
}
