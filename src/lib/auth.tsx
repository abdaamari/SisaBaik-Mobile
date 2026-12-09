import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

export type Role = 'provider' | 'partner' | 'admin';

export const ROLE_HOME = {
  provider: '/provider',
  partner: '/partner',
  admin: '/admin',
} as const;

export const ROLE_LABEL: Record<Role, string> = {
  provider: 'Penyedia makanan',
  partner: 'Mitra penyalur',
  admin: 'Admin',
};

export type Profile = {
  role: Role;
  full_name: string | null;
  organization_name: string;
  organization_type: string | null;
  phone: string | null;
  address: string | null;
  is_verified: boolean;
  points: number;
};

const PROFILE_COLUMNS =
  'role, full_name, organization_name, organization_type, phone, address, is_verified, points';

type Status = 'loading' | 'signedOut' | 'signedIn' | 'no-profile';

type AuthContextValue = {
  status: Status;
  session: Session | null;
  profile: Profile | null;
  signIn: (email: string, password: string) => Promise<Role>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

function fetchProfile(userId: string) {
  return supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).single();
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileMissing, setProfileMissing] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitialized(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });

    return () => {
      subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setProfileMissing(false);
      return;
    }

    let active = true;
    fetchProfile(userId)
      .then(({ data, error }) => {
        if (!active) return;
        setProfile(data as Profile | null);
        setProfileMissing(!data);
        if (error) console.warn('Gagal memuat profil:', error.message);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;

    const { data: nextProfile, error: profileError } = await fetchProfile(data.user.id);

    if (profileError || !nextProfile) {
      await supabase.auth.signOut();
      throw new Error('Profil akun tidak ditemukan.');
    }

    return (nextProfile as Profile).role;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    const { data } = await fetchProfile(userId);
    if (data) setProfile(data as Profile);
  }, [userId]);

  const value = useMemo<AuthContextValue>(() => {
    const status: Status = !initialized
      ? 'loading'
      : !session
        ? 'signedOut'
        : profile
          ? 'signedIn'
          : profileMissing
            ? 'no-profile'
            : 'loading';

    return { status, session, profile, signIn, signOut, refreshProfile };
  }, [initialized, session, profile, profileMissing, signIn, signOut, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return context;
}
