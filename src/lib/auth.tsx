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
import { Alert, AppState } from 'react-native';

import { clearDeviceNotifications } from './pickup-reminders';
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
  username: string | null;
  avatar_url: string | null;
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
  'username, avatar_url, role, full_name, organization_name, organization_type, phone, address, is_verified, points';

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
  const [profileResult, setProfileResult] = useState<{ userId: string; profile: Profile | null } | null>(null);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || receivedEvent) return;
      setSession(data.session);
      setInitialized(true);
    }).catch(error => {
      if (!active || receivedEvent) return;
      console.warn('Gagal memulihkan sesi:', error instanceof Error ? error.message : 'Coba masuk kembali.');
      setInitialized(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      receivedEvent = true;
      if (!next) setProfileResult(null);
      setSession(next);
      setInitialized(true);
    });

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  const userId = session?.user.id;
  const profile = profileResult?.userId === userId ? profileResult?.profile ?? null : null;
  const profileMissing = !!userId && profileResult?.userId === userId && !profileResult.profile;

  useEffect(() => {
    if (!userId) return;

    let active = true;
    let request = 0;
    const load = async () => {
      const current = ++request;
      try {
        const { data, error } = await fetchProfile(userId);
        if (!active || current !== request) return;
        if (error && error.code !== 'PGRST116') throw new Error(error.message);
        setProfileResult({ userId, profile: data as Profile | null });
      } catch (error) {
        if (active && current === request) Alert.alert('Gagal memuat profil', error instanceof Error ? error.message : 'Periksa koneksi internet.', [
          { text: 'Tutup', style: 'cancel' },
          { text: 'Coba lagi', onPress: () => { void load(); } },
        ]);
      }
    };
    void load();
    const channel = supabase.channel(`mobile-profile:${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` }, load)
      .subscribe();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void load(); });

    return () => {
      active = false;
      listener.remove();
      void supabase.removeChannel(channel);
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
    try {
      await supabase.rpc('set_push_token', { p_token: null } as never);
    } catch {
      // Best-effort token cleanup before ending session.
    }
    await clearDeviceNotifications();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await fetchProfile(userId);
    if (error) throw new Error(error.message);
    if (data) setProfileResult({ userId, profile: data as Profile });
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
