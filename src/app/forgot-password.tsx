import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountHeader, accountStyles } from '@/components/account-header';
import { PrimaryButton, TextField } from '@/components/form';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: Linking.createURL('reset-password'),
      });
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
        <ScrollView contentContainerStyle={[accountStyles.content, styles.content]} keyboardShouldPersistTaps="handled">
          <AccountHeader fallback="/login" />

          {sentTo ? (
            <View style={[styles.authCard, styles.centeredCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.mark, { backgroundColor: theme.freshSoft }]}>
                <Ionicons name="mail-open-outline" size={30} color={theme.freshInk} />
              </View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Cek email Anda</Text>
              <Text style={[styles.cardBody, { color: theme.textSecondary }]}>
                Jika <Text style={{ fontFamily: jakartaFont('bold'), color: theme.text }}>{sentTo}</Text> terdaftar, kami sudah mengirim tautan untuk mengatur ulang password.
              </Text>
              <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
                Buka tautan tersebut untuk kembali ke aplikasi dan membuat password baru.
              </Text>
              <View style={styles.fullWidth}>
                <PrimaryButton label="Kembali ke login" onPress={() => router.replace('/login')} />
              </View>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <Text style={[accountStyles.title, { color: theme.text }]}>Lupa password?</Text>
                <Text style={[styles.description, { color: theme.textSecondary }]}>
                  Masukkan email terdaftar. Kami akan mengirimkan tautan untuk mengatur ulang password Anda.
                </Text>
              </View>

              <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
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
                  <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
                    <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
                    <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <PrimaryButton label="Kirim link reset" onPress={handleSubmit} loading={submitting} />
                <PrimaryButton label="Kembali ke login" variant="outline" onPress={() => router.replace('/login')} />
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
  content: { flexGrow: 1, justifyContent: 'center' },
  header: { gap: Spacing.two },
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
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  cardTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 22, letterSpacing: -0.5 },
  cardBody: { fontFamily, fontSize: 14.5, lineHeight: 22, textAlign: 'center' },
  cardHint: { fontFamily, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  fullWidth: { width: '100%', marginTop: 6 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 12 },
  error: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13.5, lineHeight: 19 },
});
