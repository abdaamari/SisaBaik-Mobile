import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY belum diisi di .env');
}

const storage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

// shortcut: sesi disimpan di SecureStore; jika sesi tumbuh melewati batas Android (~2 KB), pindah ke enkripsi AsyncStorage.
export const supabase = createClient(url, anonKey, {
  auth: {
    ...(Platform.OS !== 'web' && { storage }),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
