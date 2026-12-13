import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { getSupabaseClient, isSupabaseConfigured } from '@/services/supabase/client';

export const PUSH_TOKENS_TABLE = 'push_tokens';

export type PushTokenProvider = 'expo';

export interface RegisteredPushToken {
  docId: string;
  token: string;
  provider: PushTokenProvider;
  platform: 'ios' | 'android';
}

export type PushRegistrationStatus =
  | 'idle'
  | 'registered'
  | 'denied'
  | 'unsupported_simulator'
  | 'requires_dev_build'
  | 'error';

export interface PushRegistrationResult {
  status: PushRegistrationStatus;
  registeredToken: RegisteredPushToken | null;
  canAskAgain?: boolean;
  message?: string;
}

const EXPO_PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[.+\]$/;

export function isValidExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN_PATTERN.test(token.trim());
}

export function configureForegroundNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export function getEasProjectId(): string | undefined {
  const fromExpoConfig = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof fromExpoConfig === 'string' && fromExpoConfig.trim()) {
    return fromExpoConfig.trim();
  }
  const fromEasConfig = Constants.easConfig?.projectId;
  if (typeof fromEasConfig === 'string' && fromEasConfig.trim()) {
    return fromEasConfig.trim();
  }
  const fromEnv = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return fromEnv.trim();
  }
  return undefined;
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync('default', {
    name: 'FindIt Updates',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2563EB',
    sound: 'default',
  });

  await Notifications.setNotificationChannelAsync('chat_messages', {
    name: 'Private Recovery Chat',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 180, 120, 180],
    lightColor: '#2563EB',
    sound: 'default',
  });
}

export async function openNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch (error) {
    console.warn('[FindIt Push] Unable to open OS notification settings:', error);
  }
}

/**
 * Upserts a private device push token into `public.push_tokens` (owner-only RLS).
 */
export async function savePushTokenToDatabase(
  userId: string,
  registered: RegisteredPushToken,
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase.from(PUSH_TOKENS_TABLE).upsert(
    {
      user_id: userId,
      token: registered.token,
      provider: registered.provider,
      platform: registered.platform,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,token' },
  );

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Removes the current device push token on logout or token rotation.
 */
export async function removePushTokenFromDatabase(
  userId: string,
  token: string,
): Promise<void> {
  if (!isSupabaseConfigured() || !userId || !token) return;
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(PUSH_TOKENS_TABLE)
      .delete()
      .eq('user_id', userId)
      .eq('token', token);
    if (error) {
      console.warn('[FindIt Push] Could not remove push token on cleanup:', error.message);
    }
  } catch (error) {
    console.warn('[FindIt Push] Could not remove push token on cleanup:', error);
  }
}

export async function registerDeviceForRemotePush(
  userId: string,
): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return {
      status: 'unsupported_simulator',
      registeredToken: null,
      message: 'Remote mobile push notifications are only available on iOS and Android devices.',
    };
  }

  if (!Device.isDevice) {
    return {
      status: 'unsupported_simulator',
      registeredToken: null,
      message: 'Physical Android or iOS device required for remote push notifications.',
    };
  }

  try {
    await ensureAndroidNotificationChannels();

    const existingPermissions = await Notifications.getPermissionsAsync();
    let finalStatus = existingPermissions.status;
    let canAskAgain = existingPermissions.canAskAgain;

    if (finalStatus !== 'granted' && canAskAgain) {
      const requested = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      finalStatus = requested.status;
      canAskAgain = requested.canAskAgain;
    }

    if (finalStatus !== 'granted') {
      return {
        status: 'denied',
        registeredToken: null,
        canAskAgain,
        message: canAskAgain
          ? 'Notification permissions were denied.'
          : 'Notifications are disabled in system settings for FindIt.',
      };
    }

    const projectId = getEasProjectId();
    if (!projectId) {
      return {
        status: 'requires_dev_build',
        registeredToken: null,
        message:
          'Remote push notifications require linking EAS (`eas init`) and installing an Android/iOS build. In-app notifications remain live.',
      };
    }

    const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!isValidExpoPushToken(expoToken.data)) {
      return {
        status: 'error',
        registeredToken: null,
        message: 'Received an unexpected push token format from Expo Push Service.',
      };
    }

    const registered: RegisteredPushToken = {
      docId: expoToken.data,
      token: expoToken.data,
      provider: 'expo',
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    };

    await savePushTokenToDatabase(userId, registered);
    return { status: 'registered', registeredToken: registered, canAskAgain: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to register push token.';
    const lower = msg.toLowerCase();
    const isExpoGoLimitation =
      lower.includes('expo go') ||
      lower.includes('development build') ||
      lower.includes('projectid') ||
      lower.includes('firebaseapp is not initialized');

    return {
      status: isExpoGoLimitation ? 'requires_dev_build' : 'error',
      registeredToken: null,
      message: msg,
    };
  }
}

/**
 * Fetches a fresh Expo Push Token after an OS-level FCM/APNs token rotation,
 * upserts it in `public.push_tokens`, and removes the stale previous token.
 */
export async function refreshExpoPushToken(
  userId: string,
  previousToken?: string | null,
): Promise<RegisteredPushToken | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  const projectId = getEasProjectId();
  if (!projectId) return null;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return null;

  const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
  if (!isValidExpoPushToken(expoToken.data)) return null;

  const refreshed: RegisteredPushToken = {
    docId: expoToken.data,
    token: expoToken.data,
    provider: 'expo',
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
  };

  await savePushTokenToDatabase(userId, refreshed);

  if (previousToken && previousToken !== refreshed.token) {
    await removePushTokenFromDatabase(userId, previousToken);
  }

  return refreshed;
}
