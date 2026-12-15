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
import { Chip, PrimaryButton, TextField } from '@/components/form';
import { GoogleSignIn } from '@/components/google-sign-in';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type RegistrationRole = 'provider' | 'partner';

const ROLES: { value: RegistrationRole; title: string; text: string; types: string[] }[] = [
  {
    value: 'provider',
    title: 'Penyedia makanan',
    text: 'Punya makanan berlebih yang masih layak dan ingin menyalurkannya.',
    types: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  },
  {
    value: 'partner',
    title: 'Mitra penyalur',
    text: 'Menjemput dan menyalurkan makanan ke penerima yang membutuhkan.',
    types: ['LSM', 'Bank Makanan', 'Yayasan', 'Komunitas'],
  },
];

function registerErrorMessage(error: unknown) {
  const { message, code } = error as { message?: string; code?: string };

  if (code === 'user_already_exists' || message?.includes('already registered')) {
    return 'Email ini sudah terdaftar. Masuk, atau pakai lupa password bila Anda tidak ingat password.';
  }
  if (code === 'over_email_send_rate_limit' || code === 'email_rate_limit_exceeded') {
    return 'Terlalu banyak percobaan email. Tunggu beberapa menit lalu coba lagi.';
  }
  if (code === 'weak_password' || message?.includes('Password should be at least')) {
    return 'Password minimal 8 karakter.';
  }
  if (code === 'email_address_invalid') {
    return 'Alamat email tidak valid. Gunakan email aktif yang bisa Anda akses.';
  }
  if (message?.includes('Network request failed')) {
    return 'Tidak bisa menghubungi server. Periksa koneksi internet.';
  }
  return message ? `Gagal mendaftar: ${message}` : 'Terjadi kesalahan. Coba lagi.';
}

export default function Register() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile } = useAuth();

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
    const cleanPhone = phone.replace(/[^0-9+\s-]/g, '');

    if (organizationName.trim().length < 2) {
      setError('Nama organisasi minimal 2 karakter.');
      return;
    }
    if (address.trim().length < 5) {
      setError('Alamat minimal 5 karakter.');
      return;
    }
    if (phone.trim() !== '' && cleanPhone !== phone.trim()) {
      setError('Format nomor telepon tidak valid. Gunakan angka, spasi, +, atau -.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError('Format email belum benar.');
      return;
    }
    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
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
            phone: cleanPhone || undefined,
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
      setError(registerErrorMessage(nextError));
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={[accountStyles.content, styles.centered]}>
          <View style={[styles.successCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.mark, { backgroundColor: theme.freshSoft }]}>
              <Ionicons name="mail-open-outline" size={30} color={theme.freshInk} />
            </View>
            <Text style={[styles.successTitle, { color: theme.text }]}>Cek email Anda</Text>
            <Text style={[styles.successBody, { color: theme.textSecondary }]}>
              Kami mengirim tautan verifikasi ke <Text style={{ fontFamily: jakartaFont('bold'), color: theme.text }}>{sentTo}</Text>. Buka tautan tersebut, lalu kembali ke aplikasi untuk masuk.
            </Text>
            <Text style={[styles.successHint, { color: theme.textSecondary }]}>
              Tidak menemukannya? Periksa folder spam atau tunggu beberapa menit.
            </Text>
            <View style={{ width: '100%', marginTop: 6 }}>
              <PrimaryButton label="Kembali ke login" onPress={() => router.replace('/login')} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={accountStyles.content} keyboardShouldPersistTaps="handled">
          <AccountHeader />

          <View style={styles.header}>
            <Text accessibilityRole="header" style={[accountStyles.title, { color: theme.text }]}>
              Buat akun SisaBaik
            </Text>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              Gratis. Pilih peran, lengkapi data organisasi, lalu verifikasi email Anda.
            </Text>
          </View>

          <GoogleSignIn onSuccess={(nextRole) => router.replace(nextRole ? ROLE_HOME[nextRole] : '/complete-profile')} />

          {/* Step 1: Role */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.sectionHead}>
              <View style={[styles.stepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.stepText, { color: theme.primary }]}>1</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Saya mendaftar sebagai</Text>
            </View>

            <View style={styles.roles}>
              {ROLES.map((item) => {
                const selected = role === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => pickRole(item.value)}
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
                      <Text style={[styles.roleTitle, { color: theme.text }]}>{item.title}</Text>
                      <Text style={[styles.roleText, { color: theme.textSecondary }]}>{item.text}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? theme.primary : theme.textSecondary}
                    />
                  </Pressable>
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
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Data organisasi</Text>
            </View>

            <TextField
              label="Nama organisasi"
              value={organizationName}
              onChangeText={setOrganizationName}
              placeholder="Contoh: Dapur Ibu"
              accessibilityLabel="Nama organisasi"
            />

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.text }]}>Jenis organisasi</Text>
              <View style={styles.chips}>
                {selectedRole.types.map((type) => (
                  <Chip
                    key={type}
                    label={type}
                    selected={organizationType === type}
                    onPress={() => setOrganizationType(type)}
                  />
                ))}
              </View>
            </View>

            <TextField
              label="Alamat"
              value={address}
              onChangeText={setAddress}
              placeholder="Alamat lengkap organisasi"
              accessibilityLabel="Alamat"
              multiline
            />

            <TextField
              label="Nomor telepon (opsional)"
              value={phone}
              onChangeText={setPhone}
              placeholder="0812xxxxxxx"
              accessibilityLabel="Nomor telepon"
              keyboardType="phone-pad"
            />
          </View>

          {/* Step 3: Credentials */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.sectionHead}>
              <View style={[styles.stepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.stepText, { color: theme.primary }]}>3</Text>
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Akun masuk</Text>
            </View>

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

            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Minimal 8 karakter"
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

          <PrimaryButton label="Daftar sekarang" onPress={handleSubmit} loading={submitting} />

          <Text style={[styles.footer, { color: theme.textSecondary }]}>
            Sudah punya akun?{' '}
            <Text
              accessibilityRole="link"
              onPress={() => router.replace('/login')}
              style={{ color: theme.primary, fontFamily: jakartaFont('bold') }}
            >
              Masuk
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
  header: { gap: Spacing.two },
  description: { fontFamily, fontSize: 15, lineHeight: 22 },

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
