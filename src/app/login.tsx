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

import { Spacing } from '@/constants/theme';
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
          <View style={styles.header}>
            <Text style={[styles.brand, { color: theme.text }]}>SisaBaik</Text>
            <Text style={[styles.tagline, { color: theme.textSecondary }]}>
              Selamat datang kembali. Masuk untuk melanjutkan mengelola donasi makanan.
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.text }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="nama@contoh.com"
              accessibilityLabel="Email"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.text }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Masukkan password"
              accessibilityLabel="Password"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoComplete="current-password"
              secureTextEntry
              textContentType="password"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}

          <Pressable
            onPress={handleSubmit}
            disabled={disabled}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.text, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={theme.background} />
            ) : (
              <Text style={[styles.buttonLabel, { color: theme.background }]}>Masuk</Text>
            )}
          </Pressable>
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
  header: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  brand: {
    fontSize: 36,
    fontWeight: '800',
  },
  tagline: {
    fontSize: 15,
    lineHeight: 22,
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  error: {
    color: '#D92D20',
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
