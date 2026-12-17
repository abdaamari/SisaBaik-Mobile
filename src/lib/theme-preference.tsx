import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Appearance, Platform, useColorScheme as useSystemColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'sisabaik.theme_preference';

type ThemePreferenceContextValue = {
  preference: ThemePreference;
  resolvedScheme: 'light' | 'dark';
  setPreference: (next: ThemePreference) => void;
};

const ThemePreferenceContext = createContext<ThemePreferenceContextValue | null>(null);

function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const stored =
          Platform.OS === 'web'
            ? typeof window !== 'undefined'
              ? window.localStorage.getItem(STORAGE_KEY)
              : null
            : await SecureStore.getItemAsync(STORAGE_KEY);
        if (active && isThemePreference(stored)) {
          setPreferenceState(stored);
          if (Platform.OS !== 'web' && typeof Appearance.setColorScheme === 'function') {
            Appearance.setColorScheme(stored === 'system' ? 'unspecified' : stored);
          }
        }
      } catch {
        // Abaikan jika storage tidak tersedia.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    if (Platform.OS !== 'web' && typeof Appearance.setColorScheme === 'function') {
      try {
        Appearance.setColorScheme(next === 'system' ? 'unspecified' : next);
      } catch {
        // Abaikan jika platform tidak mendukung override Appearance.
      }
    }
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Abaikan jika localStorage diblokir.
      }
    } else {
      void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
    }
  }, []);

  const resolvedScheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  return (
    <ThemePreferenceContext.Provider value={{ preference, resolvedScheme, setPreference }}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}

export function useThemePreference() {
  const ctx = useContext(ThemePreferenceContext);
  const systemScheme = useSystemColorScheme();
  if (!ctx) {
    return {
      preference: 'system' as ThemePreference,
      resolvedScheme: (systemScheme === 'dark' ? 'dark' : 'light') as 'light' | 'dark',
      setPreference: () => {},
    };
  }
  return ctx;
}
