import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountHeader, accountStyles } from '@/components/account-header';
import { PrimaryButton, TextField } from '@/components/form';
import { GoogleSignIn } from '@/components/google-sign-in';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';

function loginErrorMessage(error: unknown) {
  const { message, code } = error as { message?: string; code?: string };

  if (code === 'invalid_credentials' || message === 'Invalid login credentials') {
    return 'Email atau password salah. Periksa lagi lalu coba masuk.';
  }
  if (code === 'email_not_confirmed') {
    return 'Email belum diverifikasi. Buka kotak masuk atau folder spam, lalu klik tautan verifikasi.';
  }
  if (message?.includes('Network request failed')) {
    return 'Tidak bisa menghubungi server. Periksa koneksi internet.';
  }
  return message ? `Gagal masuk: ${message}` : 'Terjadi kesalahan. Coba lagi.';
}

export default function Login() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'no-profile') return <Redirect href="/complete-profile" />;
  if (status === 'signedIn' && profile) {
    return <Redirect href={ROLE_HOME[profile.role]} />;
  }

  const disabled = submitting || email.trim() === '' || password === '';

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const role = await signIn(email, password);
      router.replace(ROLE_HOME[role]);
    } catch (nextError) {
      setError(loginErrorMessage(nextError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[accountStyles.content, styles.content]}
          keyboardShouldPersistTaps="handled"
        >
          <AccountHeader />

          <View style={styles.header}>
            <Text accessibilityRole="header" style={[accountStyles.title, { color: theme.text }]}>
              Selamat datang kembali
            </Text>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              Masuk untuk melanjutkan donasi dan penyaluran makanan bersama SisaBaik.
            </Text>
          </View>

          <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <GoogleSignIn onSuccess={(role) => router.replace(role ? ROLE_HOME[role] : '/complete-profile')} />

            <View style={styles.fields}>
              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="nama@contoh.com"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
              />
              <TextField
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="Masukkan password"
                autoCapitalize="none"
                autoComplete="current-password"
                secureTextEntry
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => { if (!disabled) void handleSubmit(); }}
              />
              <Pressable onPress={() => router.push('/forgot-password')} accessibilityRole="link" style={styles.linkRow}>
                <Text style={[styles.link, { color: theme.primary }]}>Lupa password?</Text>
              </Pressable>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
                <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
                <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <PrimaryButton label="Masuk" onPress={handleSubmit} disabled={disabled} loading={submitting} />
          </View>

          <Text style={[styles.footer, { color: theme.textSecondary }]}>
            Belum punya akun?{' '}
            <Text
              accessibilityRole="link"
              onPress={() => router.push('/register')}
              style={[styles.link, { color: theme.primary }]}
            >
              Daftar gratis
            </Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
  header: { gap: Spacing.two, marginTop: Spacing.one },
  description: { fontFamily, fontSize: 15, lineHeight: 22 },
  authCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 18,
    gap: 16,
    boxShadow: '0 8px 24px rgba(18, 52, 114, 0.06)',
  },
  fields: { gap: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 12,
  },
  error: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13.5, lineHeight: 19 },
  linkRow: {
    alignSelf: 'flex-end',
    justifyContent: 'center',
    minHeight: 38,
    marginVertical: -6,
  },
  link: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  footer: { fontFamily, fontSize: 14, textAlign: 'center', marginTop: 4 },
});
