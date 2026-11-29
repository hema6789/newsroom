import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { feedItemSchema } from '@jagruthi/shared';
import type { Language } from '@jagruthi/shared';
import { publicApi } from './presentation';

const tokenKey = 'reader-push-token';
const supported = Platform.OS !== 'web' && Device.isDevice;

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

async function rpc(name: string, body: Record<string, unknown>) {
  const { origin, apikey } = publicApi();
  const response = await fetch(origin + '/rest/v1/rpc/' + name, {
    method: 'POST', headers: { apikey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Push registration failed');
}

async function unregister() {
  const stored = await AsyncStorage.getItem(tokenKey);
  if (!stored) return;
  await rpc('unregister_push_device', { p_token: stored });
  await AsyncStorage.removeItem(tokenKey);
}

async function register(language: Language, district: string | undefined, isCancelled: () => boolean) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('news', {
      name: 'News', importance: Notifications.AndroidImportance.HIGH, lightColor: '#A60808',
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted' || isCancelled()) return;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  if (isCancelled()) return;
  await rpc('register_push_device', {
    p_token: token, p_language: language, p_district: district ?? null, p_platform: Platform.OS,
  });
  await AsyncStorage.setItem(tokenKey, token);
}

/**
 * Keeps this device's push registration in step with the reader's choices.
 * Asks for permission only once `enabled` is true, so call it after onboarding.
 */
export function usePushRegistration(enabled: boolean, language?: Language, district?: string) {
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    const work = enabled && language ? register(language, district, () => cancelled) : unregister();
    work.catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, language, district]);
}

/** Opens the linked story (or the notification inbox) when the reader taps a push. */
// Notification responses do not exist on web, so the hook is a no-op there.
// Platform.OS never changes at runtime, so choosing the implementation once keeps hook order stable.
export const usePushNavigation: (ready: boolean) => void = Platform.OS === 'web' ? () => {} : usePushNavigationNative;

function usePushNavigationNative(ready: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!supported || !ready || !response) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const linked = (response.notification.request.content.data as { translation_id?: unknown } | undefined)?.translation_id;
    const id = feedItemSchema.shape.id.safeParse(linked).data;
    void Notifications.clearLastNotificationResponseAsync().catch(() => {});
    if (id) router.push({ pathname: '/article/[id]', params: { id } });
    else router.push('/notifications');
  }, [ready, response]);
}
