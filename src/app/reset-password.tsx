import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountHeader, accountStyles } from '@/components/account-header';
import { AppBackground } from '@/components/app-background';
import { PrimaryButton, TextField } from '@/components/form';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type RecoveryStatus = 'checking' | 'ready' | 'invalid';

export default function ResetPassword() {
  const theme = useTheme();
  const router = useRouter();
  const { pick } = useLanguage();
  const url = Linking.useLinkingURL();
  const [status, setStatus] = useState<RecoveryStatus>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!url) return;
    let active = true;

    const validateLink = async () => {
      try {
        const callback = new URL(url);
        const hash = new URLSearchParams(callback.hash.slice(1));
        const code = callback.searchParams.get('code');
        const tokenHash = callback.searchParams.get('token_hash') ?? hash.get('token_hash');
        const type = callback.searchParams.get('type') ?? hash.get('type');

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (tokenHash && type === 'recovery') {
          const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
          if (verifyError) throw verifyError;
        } else {
          const accessToken = hash.get('access_token');
          const refreshToken = hash.get('refresh_token');
          if (type !== 'recovery' || !accessToken || !refreshToken) throw new Error('Tautan reset tidak valid.');
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !data.session) throw sessionError ?? new Error('Sesi reset tidak ditemukan.');
        if (active) setStatus('ready');
      } catch {
        if (active) setStatus('invalid');
      }
    };

    void validateLink();
    return () => { active = false; };
  }, [url]);

  const savePassword = async () => {
    if (password.length < 8) {
      setError(pick('Password minimal 8 karakter.', 'Password must be at least 8 characters.'));
      return;
    }
    if (password !== confirmation) {
      setError(pick('Konfirmasi password tidak cocok.', 'Password confirmation does not match.'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session) {
        setStatus('invalid');
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      try {
        await supabase.auth.signOut();
      } catch {
        // Password is already updated, so continue to login if session cleanup fails.
      }
      Alert.alert(
        pick('Password diperbarui', 'Password updated'),
        pick('Silakan masuk dengan password baru.', 'Please sign in with your new password.'),
        [{ text: pick('Masuk', 'Sign In'), onPress: () => router.replace('/login') }]
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : pick('Password belum dapat diperbarui. Coba lagi.', 'Could not update password. Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AccountHeader fallback="/login" />

          {status === 'checking' ? (
            <View style={styles.center}>
              <ActivityIndicator color={theme.primary} />
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                {pick('Memeriksa tautan reset…', 'Verifying reset link…')}
              </Text>
            </View>
          ) : status === 'invalid' ? (
            <View style={[styles.authCard, styles.centeredCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.mark, { backgroundColor: theme.urgentSoft }]}>
                <Ionicons name="link-outline" size={28} color={theme.urgentInk} />
              </View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {pick('Tautan reset tidak valid', 'Invalid reset link')}
              </Text>
              <Text style={[styles.cardBody, { color: theme.textSecondary }]}>
                {pick(
                  'Tautan mungkin kedaluwarsa atau sudah digunakan. Minta tautan baru untuk melanjutkan.',
                  'The link may have expired or already been used. Request a new link to continue.'
                )}
              </Text>
              <View style={styles.fullWidth}>
                <PrimaryButton
                  label={pick('Minta tautan reset baru', 'Request new reset link')}
                  onPress={() => router.replace('/forgot-password')}
                />
                <PrimaryButton
                  label={pick('Kembali ke login', 'Back to sign in')}
                  variant="outline"
                  onPress={() => router.replace('/login')}
                />
              </View>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <Text style={[accountStyles.title, { color: theme.text }]}>
                  {pick('Buat password baru', 'Create new password')}
                </Text>
                <Text style={[styles.description, { color: theme.textSecondary }]}>
                  {pick(
                    'Gunakan password baru dengan minimal 8 karakter.',
                    'Use a new password with at least 8 characters.'
                  )}
                </Text>
              </View>

              <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <TextField
                  label={pick('Password baru', 'New password')}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={pick('Minimal 8 karakter', 'At least 8 characters')}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  secureTextEntry
                />
                <TextField
                  label={pick('Konfirmasi password baru', 'Confirm new password')}
                  value={confirmation}
                  onChangeText={setConfirmation}
                  placeholder={pick('Ulangi password baru', 'Re-enter new password')}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  secureTextEntry
                />
                {error ? (
                  <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
                    <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
                    <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                      {error}
                    </Text>
                  </View>
                ) : null}
                <PrimaryButton label={pick('Simpan password baru', 'Save new password')} onPress={savePassword} loading={saving} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { ...accountStyles.content, flexGrow: 1, justifyContent: 'center' },
  header: { gap: Spacing.two },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  description: { fontFamily, fontSize: 15, lineHeight: 22 },
  authCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    boxShadow: '0 8px 24px rgba(18, 52, 114, 0.06)',
  },
  centeredCard: { alignItems: 'center', padding: 24 },
  mark: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  cardTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 20, letterSpacing: -0.4, textAlign: 'center' },
  cardBody: { fontFamily, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  fullWidth: { width: '100%', gap: 10, marginTop: 6 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 12 },
  error: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13.5, lineHeight: 19 },
});
