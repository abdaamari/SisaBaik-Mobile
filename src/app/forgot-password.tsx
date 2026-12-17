import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountHeader, accountStyles } from '@/components/account-header';
import { AppBackground } from '@/components/app-background';
import { PrimaryButton, TextField } from '@/components/form';
import { HeroCard } from '@/components/hero-card';
import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const theme = useTheme();
  const router = useRouter();
  const { pick } = useLanguage();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError(pick('Format email belum benar.', 'Invalid email format.'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: Linking.createURL('reset-password'),
      });
      if (resetError) {
        setError(
          pick(
            'Tautan reset belum dapat dikirim. Coba lagi beberapa saat.',
            'Could not send reset link yet. Please try again shortly.'
          )
        );
        return;
      }
      setSentTo(cleanEmail);
    } catch {
      setError(
        pick(
          'Terjadi gangguan jaringan. Periksa koneksi lalu coba lagi.',
          'Network error. Check your connection and try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[accountStyles.content, styles.content]} keyboardShouldPersistTaps="handled">
          <AccountHeader fallback="/login" />

          {sentTo ? (
            <View style={[styles.authCard, styles.centeredCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.mark, { backgroundColor: theme.freshSoft }]}>
                <Ionicons name="mail-open-outline" size={30} color={theme.freshInk} />
              </View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {pick('Cek email Anda', 'Check your email')}
              </Text>
              <Text style={[styles.cardBody, { color: theme.textSecondary }]}>
                {pick('Jika ', 'If ')}
                <Text style={{ fontFamily: jakartaFont('bold'), color: theme.text }}>{sentTo}</Text>
                {pick(
                  ' terdaftar, kami sudah mengirim tautan untuk mengatur ulang password.',
                  ' is registered, we have sent a link to reset your password.'
                )}
              </Text>
              <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
                {pick(
                  'Buka tautan tersebut untuk kembali ke aplikasi dan membuat password baru.',
                  'Open the link to return to the app and create a new password.'
                )}
              </Text>
              <View style={styles.fullWidth}>
                <PrimaryButton label={pick('Kembali ke login', 'Back to sign in')} onPress={() => router.replace('/login')} />
              </View>
            </View>
          ) : (
            <>
              <HeroCard contentStyle={styles.heroBannerContent}>
                <View style={styles.heroIconBox}>
                  <Ionicons name="key-outline" size={22} color="#FFEBB7" />
                </View>
                <View style={styles.heroCopy}>
                  <Text style={styles.heroTitle}>
                    {pick('Lupa password?', 'Forgot password?')}
                  </Text>
                  <Text style={styles.heroSub}>
                    {pick('Kami kirim tautan reset ke email Anda.', 'We will send a reset link to your email.')}
                  </Text>
                </View>
              </HeroCard>

              <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <TextField
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder={pick('nama@contoh.com', 'name@example.com')}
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

                <PrimaryButton label={pick('Kirim link reset', 'Send reset link')} onPress={handleSubmit} loading={submitting} />
                <PrimaryButton label={pick('Kembali ke login', 'Back to sign in')} variant="outline" onPress={() => router.replace('/login')} />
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
  heroBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 2 },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 19.5,
    lineHeight: 24.5,
    letterSpacing: -0.5,
  },
  heroSub: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
  },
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
