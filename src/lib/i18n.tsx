import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import type { DonationStatus } from './donations';
import type { ThemePreference } from './theme-preference';

export type Language = 'id' | 'en';

const STORAGE_KEY = 'sisabaik.language';

type LanguageContextValue = {
  lang: Language;
  locale: 'id-ID' | 'en-US';
  setLang: (next: Language) => void;
  pick: <T>(idValue: T, enValue: T) => T;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function isLanguage(value: string | null | undefined): value is Language {
  return value === 'id' || value === 'en';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>('id');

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
        if (active && isLanguage(stored)) {
          setLangState(stored);
        }
      } catch {
        // Ignore if storage is unavailable.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore if localStorage is blocked.
      }
    } else {
      void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      locale: lang === 'en' ? 'en-US' : 'id-ID',
      setLang,
      pick: <T,>(idValue: T, enValue: T): T => (lang === 'en' ? enValue : idValue),
    }),
    [lang, setLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'id',
      locale: 'id-ID',
      setLang: () => {},
      pick: <T,>(idValue: T) => idValue,
    };
  }
  return ctx;
}

export function roleLabel(role: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    provider: ['Penyedia makanan', 'Food Provider'],
    partner: ['Mitra penyalur', 'Distribution Partner'],
    admin: ['Admin', 'Admin'],
  };
  const pair = map[role];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : role;
}

export function statusLabel(status: DonationStatus | string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    available: ['Tersedia', 'Available'],
    claimed: ['Diklaim', 'Claimed'],
    delivered: ['Disalurkan', 'Delivered'],
    cancelled: ['Dibatalkan', 'Cancelled'],
  };
  const pair = map[status];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : status;
}

export function orderStatusLabel(status: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    claimed: ['Diklaim', 'Claimed'],
    in_transit: ['Sedang dijemput', 'Picking up'],
    completed: ['Selesai', 'Completed'],
    cancelled: ['Dibatalkan', 'Cancelled'],
  };
  const pair = map[status];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : status;
}

export function redemptionStatusLabel(status: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    pending: ['Menunggu', 'Pending'],
    approved: ['Disetujui', 'Approved'],
    completed: ['Selesai', 'Completed'],
    rejected: ['Ditolak', 'Rejected'],
    cancelled: ['Dibatalkan', 'Cancelled'],
  };
  const pair = map[status];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : status;
}

export function categoryLabel(category: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    'Makanan Berat': ['Makanan Berat', 'Main Meals'],
    'Roti/Kue': ['Roti/Kue', 'Bakery & Pastry'],
    Minuman: ['Minuman', 'Beverages'],
    'Buah/Sayur': ['Buah/Sayur', 'Produce'],
    Lainnya: ['Lainnya', 'Other'],
  };
  const pair = map[category];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : category;
}

export function unitLabel(unit: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    porsi: ['porsi', 'portions'],
    buah: ['buah', 'pcs'],
    gelas: ['gelas', 'cups'],
    potong: ['potong', 'slices'],
    kg: ['kg', 'kg'],
    ons: ['ons', 'oz'],
  };
  const pair = map[unit];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : unit;
}

export function orgTypeLabel(orgType: string, lang: Language): string {
  const map: Record<string, [string, string]> = {
    Restoran: ['Restoran', 'Restaurant'],
    Katering: ['Katering', 'Catering'],
    'Toko Roti': ['Toko Roti', 'Bakery'],
    Hotel: ['Hotel', 'Hotel'],
    Kantin: ['Kantin', 'Cafeteria'],
    LSM: ['LSM', 'NGO'],
    'Bank Makanan': ['Bank Makanan', 'Food Bank'],
    Yayasan: ['Yayasan', 'Foundation'],
    Komunitas: ['Komunitas', 'Community'],
  };
  const pair = map[orgType];
  return pair ? (lang === 'en' ? pair[1] : pair[0]) : orgType;
}

export function themeLabel(pref: ThemePreference, lang: Language): string {
  if (pref === 'system') return lang === 'en' ? 'System' : 'Sistem';
  if (pref === 'light') return lang === 'en' ? 'Light' : 'Terang';
  return lang === 'en' ? 'Dark' : 'Gelap';
}

export function freshnessText(expiry: string, lang: Language, now = Date.now()): string {
  const remaining = Math.max(0, new Date(expiry).getTime() - now);
  const minutes = Math.ceil(remaining / 60_000);
  if (!minutes) return lang === 'en' ? 'Expired' : 'Waktu habis';
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return lang === 'en' ? `${hours}h ${rem}m` : `${hours} jam ${rem} menit`;
}
