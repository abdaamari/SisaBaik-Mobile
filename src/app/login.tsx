import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountHeader, accountStyles } from '@/components/account-header';
import { AppBackground } from '@/components/app-background';
import { PrimaryButton, TextField } from '@/components/form';
import { GoogleSignIn } from '@/components/google-sign-in';
import { HeroCard } from '@/components/hero-card';
import { JellySticker } from '@/components/jelly-sticker';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { useLanguage, type Language } from '@/lib/i18n';

function loginErrorMessage(error: unknown, lang: Language) {
  const { message, code } = error as { message?: string; code?: string };

  if (code === 'invalid_credentials' || message === 'Invalid login credentials') {
    return lang === 'en'
      ? 'Incorrect email or password. Please check and try again.'
      : 'Email atau password salah. Periksa lagi lalu coba masuk.';
  }
  if (code === 'email_not_confirmed') {
    return lang === 'en'
      ? 'Email not verified yet. Check your inbox or spam folder and click the verification link.'
      : 'Email belum diverifikasi. Buka kotak masuk atau folder spam, lalu klik tautan verifikasi.';
  }
  if (message?.includes('Network request failed')) {
    return lang === 'en'
      ? 'Unable to reach the server. Check your internet connection.'
      : 'Tidak bisa menghubungi server. Periksa koneksi internet.';
  }
  return message
    ? lang === 'en'
      ? `Sign-in failed: ${message}`
      : `Gagal masuk: ${message}`
    : lang === 'en'
      ? 'Something went wrong. Please try again.'
      : 'Terjadi kesalahan. Coba lagi.';
}

export default function Login() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile, signIn } = useAuth();
  const { lang, pick } = useLanguage();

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
      setError(loginErrorMessage(nextError, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[accountStyles.content, styles.content]}
          keyboardShouldPersistTaps="handled"
        >
          <AccountHeader />

          <HeroCard contentStyle={styles.heroBannerContent}>
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                {pick('Selamat datang kembali', 'Welcome back')}
              </Text>
              <Text style={styles.heroSub}>
                {pick('Lanjutkan berbagi & selamatkan makanan.', 'Continue sharing & rescuing food.')}
              </Text>
            </View>
            <JellySticker
              style={styles.heroSticker}
              accessibilityLabel={pick('Stiker Selamatkan Makanan', 'Save Food sticker')}
            />
          </HeroCard>

          <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <GoogleSignIn onSuccess={(role) => router.replace(role ? ROLE_HOME[role] : '/complete-profile')} />

            <View style={styles.fields}>
              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder={pick('nama@contoh.com', 'name@example.com')}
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
                placeholder={pick('Masukkan password', 'Enter your password')}
                autoCapitalize="none"
                autoComplete="current-password"
                secureTextEntry
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => { if (!disabled) void handleSubmit(); }}
              />
              <SpringPressable
                onPress={() => router.push('/forgot-password')}
                scaleTo={0.94}
                accessibilityRole="link"
                style={styles.linkRow}
              >
                <Text style={[styles.link, { color: theme.primary }]}>
                  {pick('Lupa password?', 'Forgot password?')}
                </Text>
              </SpringPressable>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
                <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
                <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <PrimaryButton label={pick('Masuk', 'Sign In')} onPress={handleSubmit} disabled={disabled} loading={submitting} />
          </View>

          <Text style={[styles.footer, { color: theme.textSecondary }]}>
            {pick('Belum punya akun?', "Don't have an account?")}{' '}
            <Text
              accessibilityRole="link"
              onPress={() => router.push('/register')}
              style={[styles.link, { color: theme.primary }]}
            >
              {pick('Daftar gratis', 'Sign up free')}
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
  heroBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 3 },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.5,
  },
  heroSub: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
  },
  heroSticker: { width: 46, height: 46 },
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
