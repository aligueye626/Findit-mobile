import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseClientConfig {
  url: string;
  publishableKey: string;
}

export function getSupabaseClientConfig(): SupabaseClientConfig {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  // Prefer modern Supabase publishable keys (`sb_publishable_...`), falling back to legacy anon key
  const publishableKey =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';

  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabaseClientConfig();
  return Boolean(url && publishableKey);
}

const isSSR = typeof window === 'undefined';

const expoAsyncStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web' && isSSR) return null;
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web' && isSSR) return;
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web' && isSSR) return;
    await AsyncStorage.removeItem(key);
  },
};

let cachedClient: SupabaseClient | null = null;
let appStateListenerRegistered = false;

/**
 * Returns the lazily-initialized singleton Supabase client configured with
 * AsyncStorage session persistence and React Native AppState auto-refresh.
 */
export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local and restart Expo with `npx expo start --clear`.',
    );
  }

  const { url, publishableKey } = getSupabaseClientConfig();

  cachedClient = createClient(url, publishableKey, {
    auth: {
      storage: expoAsyncStorageAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  if (Platform.OS !== 'web' && !appStateListenerRegistered) {
    appStateListenerRegistered = true;
    AppState.addEventListener('change', (state) => {
      if (!cachedClient) return;
      if (state === 'active') {
        cachedClient.auth.startAutoRefresh();
      } else {
        cachedClient.auth.stopAutoRefresh();
      }
    });
  }

  return cachedClient;
}
