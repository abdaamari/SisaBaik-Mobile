import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, TextField } from '@/components/form';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const theme = useTheme();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError('Format email belum benar.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      // Tautan email diarahkan ke halaman reset web (Site URL Supabase), bukan deep link aplikasi.
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (resetError) {
        setError('Tautan reset belum dapat dikirim. Coba lagi beberapa saat.');
        return;
      }
      setSentTo(cleanEmail);
    } catch {
      setError('Terjadi gangguan jaringan. Periksa koneksi lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
              style={styles.back}
            >
              <Ionicons name="arrow-back-outline" size={22} color={theme.text} />
            </Pressable>
          </View>

          {sentTo ? (
            <>
              <View style={[styles.mark, { backgroundColor: theme.secondary }]}>
                <Ionicons name="mail-outline" size={28} color={theme.text} />
              </View>
              <Text style={[styles.title, { color: theme.text }]}>Cek email Anda</Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                Jika {sentTo} terdaftar, kami sudah mengirim tautan untuk mengatur ulang password.
              </Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                Buka tautan itu di browser, atur password baru, lalu kembali ke aplikasi dan masuk.
              </Text>
              <PrimaryButton label="Kembali ke login" onPress={() => router.replace('/login')} />
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: theme.text }]}>Lupa password?</Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                Masukkan email yang terdaftar. Kami akan mengirimkan tautan untuk mengatur ulang password Anda.
              </Text>

              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="nama@contoh.com"
                accessibilityLabel="Email"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
              />

              {error ? (
                <Text
                  accessibilityRole="alert"
                  style={[styles.error, { color: theme.destructiveInk, backgroundColor: theme.destructiveSoft }]}
                >
                  {error}
                </Text>
              ) : null}

              <PrimaryButton label="Kirim link reset" onPress={handleSubmit} loading={submitting} />
              <PrimaryButton label="Kembali ke login" variant="outline" onPress={() => router.replace('/login')} />
            </>
          )}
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
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  topBar: {
    flexDirection: 'row',
  },
  back: {
    padding: Spacing.two,
    marginLeft: -Spacing.two,
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  description: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    fontFamily,
    borderRadius: 12,
    padding: Spacing.three,
    fontSize: 14,
    lineHeight: 20,
  },
});
