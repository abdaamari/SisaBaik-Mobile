import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fontFamily, Spacing } from '@/constants/theme';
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
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => router.replace('/landing')}
            accessibilityRole="button"
            accessibilityLabel="Kembali ke beranda"
            style={styles.back}
          >
            <Ionicons name="arrow-back-outline" size={22} color={theme.text} />
          </Pressable>

          <View style={styles.brand}>
            <View style={[styles.mark, { backgroundColor: theme.primary }]}>
              <Ionicons name="leaf" size={22} color={theme.primaryForeground} />
            </View>
            <Text style={[styles.wordmark, { color: theme.text }]}>SisaBaik</Text>
          </View>

          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>Selamat datang kembali</Text>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              Masuk untuk melanjutkan mengelola donasi makanan Anda.
            </Text>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.text }]}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="nama@contoh.com"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Email"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                style={[
                  styles.input,
                  { color: theme.text, backgroundColor: theme.card, borderColor: theme.input },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.text }]}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Masukkan password"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Password"
                autoCapitalize="none"
                autoComplete="current-password"
                secureTextEntry
                textContentType="password"
                style={[
                  styles.input,
                  { color: theme.text, backgroundColor: theme.card, borderColor: theme.input },
                ]}
              />
            </View>

            {error ? (
              <Text
                accessibilityRole="alert"
                style={[styles.error, { color: theme.destructiveInk, backgroundColor: theme.destructiveSoft }]}
              >
                {error}
              </Text>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={disabled}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: theme.primary,
                  opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={theme.primaryForeground} />
              ) : (
                <Text style={[styles.buttonLabel, { color: theme.primaryForeground }]}>Masuk</Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => router.push('/forgot-password')}
              accessibilityRole="link"
              style={styles.linkRow}
            >
              <Text style={[styles.link, { color: theme.text }]}>Lupa password?</Text>
            </Pressable>

            <Text style={[styles.footer, { color: theme.textSecondary }]}>
              Belum punya akun?{' '}
              <Text
                accessibilityRole="link"
                onPress={() => router.push('/register')}
                style={[styles.link, { color: theme.text }]}
              >
                Daftar
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  back: {
    alignSelf: 'flex-start',
    padding: Spacing.two,
    marginLeft: -Spacing.two,
  },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontFamily,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  header: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  title: {
    fontFamily,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  description: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  form: {
    gap: Spacing.three,
    marginTop: Spacing.four,
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontFamily,
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    fontFamily,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  error: {
    fontFamily,
    borderRadius: 12,
    padding: Spacing.three,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    borderRadius: 999,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  buttonLabel: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  linkRow: {
    alignSelf: 'center',
    padding: Spacing.two,
  },
  link: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    fontFamily,
    fontSize: 14,
    textAlign: 'center',
  },
});
