import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from '@/lib/supabase';
import type { Role } from '@/lib/auth';

WebBrowser.maybeCompleteAuthSession();

export async function signInWithGoogle(): Promise<Role | 'no-profile' | null> {
  const redirectTo = Linking.createURL('auth/callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (!data.url) throw new Error('Tautan login Google tidak tersedia.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return null;

  const callback = new URL(result.url);
  const code = callback.searchParams.get('code');
  if (code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
  } else {
    const tokens = new URLSearchParams(callback.hash.slice(1));
    const accessToken = tokens.get('access_token');
    const refreshToken = tokens.get('refresh_token');
    if (!accessToken || !refreshToken) throw new Error('Respons login Google tidak lengkap.');
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (sessionError) throw sessionError;
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw userError ?? new Error('Sesi Google tidak ditemukan.');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  return (profile?.role as Role | undefined) ?? 'no-profile';
}
