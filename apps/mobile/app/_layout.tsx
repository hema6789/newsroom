import "@jagruthi/locales";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});

export default function Layout() {
  return <QueryClientProvider client={client}>
    <Stack screenOptions={{ headerShown: false }} />
  </QueryClientProvider>;
}
