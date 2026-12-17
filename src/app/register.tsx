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
import { Chip, PrimaryButton, TextField } from '@/components/form';
import { GoogleSignIn } from '@/components/google-sign-in';
import { HeroCard } from '@/components/hero-card';
import { JellySticker } from '@/components/jelly-sticker';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { orgTypeLabel, useLanguage, type Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type RegistrationRole = 'provider' | 'partner';

const ROLES: { value: RegistrationRole; titleId: string; titleEn: string; textId: string; textEn: string; types: string[] }[] = [
  {
    value: 'provider',
    titleId: 'Penyedia makanan',
    titleEn: 'Food Provider',
    textId: 'Punya makanan berlebih yang masih layak dan ingin menyalurkannya.',
    textEn: 'Have edible surplus food and want to share it.',
    types: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  },
  {
    value: 'partner',
    titleId: 'Mitra penyalur',
    titleEn: 'Distribution Partner',
    textId: 'Menjemput dan menyalurkan makanan ke penerima yang membutuhkan.',
    textEn: 'Pick up and distribute food to people in need.',
    types: ['LSM', 'Bank Makanan', 'Yayasan', 'Komunitas'],
  },
];

function registerErrorMessage(error: unknown, lang: Language) {
  const { message, code } = error as { message?: string; code?: string };

  if (code === 'user_already_exists' || message?.includes('already registered')) {
    return lang === 'en'
      ? 'This email is already registered. Sign in, or use forgot password if you do not remember your password.'
      : 'Email ini sudah terdaftar. Masuk, atau pakai lupa password bila Anda tidak ingat password.';
  }
  if (code === 'over_email_send_rate_limit' || code === 'email_rate_limit_exceeded') {
    return lang === 'en'
      ? 'Too many email attempts. Wait a few minutes and try again.'
      : 'Terlalu banyak percobaan email. Tunggu beberapa menit lalu coba lagi.';
  }
  if (code === 'weak_password' || message?.includes('Password should be at least')) {
    return lang === 'en'
      ? 'Password must be at least 8 characters.'
      : 'Password minimal 8 karakter.';
  }
  if (code === 'email_address_invalid') {
    return lang === 'en'
      ? 'Invalid email address. Please use an active email you can access.'
      : 'Alamat email tidak valid. Gunakan email aktif yang bisa Anda akses.';
  }
  if (message?.includes('Network request failed')) {
    return lang === 'en'
      ? 'Unable to reach the server. Check your internet connection.'
      : 'Tidak bisa menghubungi server. Periksa koneksi internet.';
  }
  return message
    ? lang === 'en'
      ? `Registration failed: ${message}`
      : `Gagal mendaftar: ${message}`
    : lang === 'en'
      ? 'Something went wrong. Please try again.'
      : 'Terjadi kesalahan. Coba lagi.';
}

export default function Register() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile } = useAuth();
  const { lang, pick } = useLanguage();

  const [role, setRole] = useState<RegistrationRole>('provider');
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState(ROLES[0].types[0]);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (status === 'no-profile') return <Redirect href="/complete-profile" />;
  if (status === 'signedIn' && profile) {
    return <Redirect href={ROLE_HOME[profile.role]} />;
  }

  const selectedRole = ROLES.find((item) => item.value === role) ?? ROLES[0];

  const pickRole = (next: RegistrationRole) => {
    setRole(next);
    const nextRole = ROLES.find((item) => item.value === next) ?? ROLES[0];
    setOrganizationType(nextRole.types[0]);
  };

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    const trimmedPhone = phone.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');

    if (organizationName.trim().length < 2) {
      setError(pick('Nama organisasi minimal 2 karakter.', 'Organization name must be at least 2 characters.'));
      return;
    }
    if (address.trim().length < 5) {
      setError(pick('Alamat minimal 5 karakter.', 'Address must be at least 5 characters.'));
      return;
    }
    if (!trimmedPhone) {
      setError(pick('Nomor telepon wajib diisi.', 'Phone number is required.'));
      return;
    }
    if (trimmedPhone.length > 30 || !/^[0-9+\s-]+$/.test(trimmedPhone) || phoneDigits.length < 8 || phoneDigits.length > 15) {
      setError(
        pick(
          'Format nomor telepon tidak valid (minimal 8 digit, gunakan angka, spasi, +, atau -).',
          'Invalid phone number format (at least 8 digits, use digits, spaces, +, or -).'
        )
      );
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError(pick('Format email belum benar.', 'Invalid email format.'));
      return;
    }
    if (password.length < 8) {
      setError(pick('Password minimal 8 karakter.', 'Password must be at least 8 characters.'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            role,
            organization_name: organizationName.trim(),
            organization_type: organizationType,
            phone: trimmedPhone,
            address: address.trim(),
          },
        },
      });
      if (signUpError) throw signUpError;

      // Konfirmasi email aktif: sign-up tidak mengembalikan sesi, pengguna harus verifikasi dulu.
      if (!data.session) {
        setSentTo(cleanEmail);
        return;
      }
      router.replace(ROLE_HOME[role]);
    } catch (nextError) {
      setError(registerErrorMessage(nextError, lang));
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <AppBackground />
        <ScrollView contentContainerStyle={[accountStyles.content, styles.centered]}>
          <View style={[styles.successCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.mark, { backgroundColor: theme.freshSoft }]}>
              <Ionicons name="mail-open-outline" size={30} color={theme.freshInk} />
            </View>
            <Text style={[styles.successTitle, { color: theme.text }]}>
              {pick('Cek email Anda', 'Check your email')}
            </Text>
            <Text style={[styles.successBody, { color: theme.textSecondary }]}>
              {pick('Kami mengirim tautan verifikasi ke ', 'We sent a verification link to ')}
              <Text style={{ fontFamily: jakartaFont('bold'), color: theme.text }}>{sentTo}</Text>
              {pick(
                '. Buka tautan tersebut, lalu kembali ke aplikasi untuk masuk.',
                '. Open the link, then return to the app to sign in.'
              )}
            </Text>
            <Text style={[styles.successHint, { color: theme.textSecondary }]}>
              {pick(
                'Tidak menemukannya? Periksa folder spam atau tunggu beberapa menit.',
                "Can't find it? Check your spam folder or wait a few minutes."
              )}
            </Text>
            <View style={{ width: '100%', marginTop: 6 }}>
              <PrimaryButton label={pick('Kembali ke login', 'Back to sign in')} onPress={() => router.replace('/login')} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={accountStyles.content} keyboardShouldPersistTaps="handled">
          <AccountHeader />

          <HeroCard contentStyle={styles.heroBannerContent}>
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                {pick('Buat akun SisaBaik', 'Create a SisaBaik account')}
              </Text>
              <Text style={styles.heroSub}>
                {pick('Gratis · Pilih peran & mulai berbagi.', 'Free · Pick your role & start sharing.')}
              </Text>
            </View>
            <JellySticker
              style={styles.heroSticker}
              accessibilityLabel={pick('Stiker Selamatkan Makanan', 'Save Food sticker')}
            />
          </HeroCard>

          <GoogleSignIn onSuccess={(nextRole) => router.replace(nextRole ? ROLE_HOME[nextRole] : '/complete-profile')} />

          {/* Step 1: Role */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.sectionHead}>
              <View style={[styles.stepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.stepText, { color: theme.primary }]}>1</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {pick('Saya mendaftar sebagai', 'I am registering as')}
              </Text>
            </View>

            <View style={styles.roles}>
              {ROLES.map((item) => {
                const selected = role === item.value;
                return (
                  <SpringPressable
                    key={item.value}
                    onPress={() => pickRole(item.value)}
                    scaleTo={0.975}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                    style={[
                      styles.roleCard,
                      {
                        backgroundColor: selected ? theme.secondary : theme.muted,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.roleIconBox,
                        { backgroundColor: selected ? theme.primary : theme.card },
                      ]}
                    >
                      <Ionicons
                        name={item.value === 'provider' ? 'storefront-outline' : 'people-outline'}
                        size={21}
                        color={selected ? theme.primaryForeground : theme.primary}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[styles.roleTitle, { color: theme.text }]}>
                        {pick(item.titleId, item.titleEn)}
                      </Text>
                      <Text style={[styles.roleText, { color: theme.textSecondary }]}>
                        {pick(item.textId, item.textEn)}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? theme.primary : theme.textSecondary}
                    />
                  </SpringPressable>
                );
              })}
            </View>
          </View>

          {/* Step 2: Organization */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.sectionHead}>
              <View style={[styles.stepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.stepText, { color: theme.primary }]}>2</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {pick('Data organisasi', 'Organization details')}
              </Text>
            </View>

            <TextField
              label={pick('Nama organisasi', 'Organization name')}
              value={organizationName}
              onChangeText={setOrganizationName}
              placeholder={pick('Contoh: Dapur Ibu', 'e.g. Ibu Kitchen')}
              accessibilityLabel={pick('Nama organisasi', 'Organization name')}
            />

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.text }]}>
                {pick('Jenis organisasi', 'Organization type')}
              </Text>
              <View style={styles.chips}>
                {selectedRole.types.map((type) => (
                  <Chip
                    key={type}
                    label={orgTypeLabel(type, lang)}
                    selected={organizationType === type}
                    onPress={() => setOrganizationType(type)}
                  />
                ))}
              </View>
            </View>

            <TextField
              label={pick('Alamat', 'Address')}
              value={address}
              onChangeText={setAddress}
              placeholder={pick('Alamat lengkap organisasi', 'Full organization address')}
              accessibilityLabel={pick('Alamat', 'Address')}
              multiline
            />

            <TextField
              label={pick('Nomor telepon', 'Phone number')}
              value={phone}
              onChangeText={setPhone}
              placeholder="0812xxxxxxx"
              accessibilityLabel={pick('Nomor telepon', 'Phone number')}
              keyboardType="phone-pad"
              maxLength={30}
            />
          </View>

          {/* Step 3: Credentials */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.sectionHead}>
              <View style={[styles.stepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.stepText, { color: theme.primary }]}>3</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {pick('Akun masuk', 'Sign-in credentials')}
              </Text>
            </View>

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

            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder={pick('Minimal 8 karakter', 'At least 8 characters')}
              accessibilityLabel="Password"
              autoCapitalize="none"
              autoComplete="new-password"
              secureTextEntry
              textContentType="newPassword"
            />
          </View>

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
              <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
              <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <PrimaryButton label={pick('Daftar sekarang', 'Sign up now')} onPress={handleSubmit} loading={submitting} />

          <Text style={[styles.footer, { color: theme.textSecondary }]}>
            {pick('Sudah punya akun?', 'Already have an account?')}{' '}
            <Text
              accessibilityRole="link"
              onPress={() => router.replace('/login')}
              style={{ color: theme.primary, fontFamily: jakartaFont('bold') }}
            >
              {pick('Masuk', 'Sign In')}
            </Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centered: { flexGrow: 1, justifyContent: 'center' },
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

  sectionCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: jakartaFont('extrabold'), fontSize: 13 },
  sectionTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16, letterSpacing: -0.3 },

  roles: { gap: 10 },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 13,
    gap: 12,
  },
  roleIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTitle: { fontFamily: jakartaFont('bold'), fontSize: 15.5 },
  roleText: { fontFamily, fontSize: 13, lineHeight: 18 },
  field: { gap: Spacing.two },
  label: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 12,
  },
  error: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13.5, lineHeight: 19 },
  footer: { fontFamily, fontSize: 14, textAlign: 'center', marginTop: Spacing.one },

  successCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    boxShadow: '0 8px 24px rgba(18, 52, 114, 0.06)',
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 22, letterSpacing: -0.5 },
  successBody: { fontFamily, fontSize: 14.5, lineHeight: 22, textAlign: 'center' },
  successHint: { fontFamily, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
