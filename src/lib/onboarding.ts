import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ONBOARDING_KEY = 'sisabaik.onboarding_seen';

export async function hasSeenOnboarding(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    const value = await SecureStore.getItemAsync(ONBOARDING_KEY);
    return value === '1';
  } catch {
    return false;
  }
}

export async function markOnboardingSeen(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(ONBOARDING_KEY, '1');
  } catch {
    // Abaikan jika storage tidak tersedia.
  }
}
