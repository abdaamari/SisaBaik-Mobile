import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip, PrimaryButton, TextField } from '@/components/form';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type RegistrationRole = 'provider' | 'partner';

const ROLES: { value: RegistrationRole; title: string; text: string; types: string[] }[] = [
  {
    value: 'provider',
    title: 'Penyedia makanan',
    text: 'Punya makanan berlebih yang masih layak, dan ingin menyalurkannya.',
    types: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  },
  {
    value: 'partner',
    title: 'Mitra penyalur',
    text: 'Menjemput dan menyalurkan makanan ke orang yang membutuhkan.',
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
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.mark, { backgroundColor: theme.secondary }]}>
            <Ionicons name="mail-outline" size={28} color={theme.text} />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>Cek email Anda</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Kami mengirim tautan verifikasi ke {sentTo}. Buka tautan itu, lalu kembali ke aplikasi dan masuk.
          </Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Tidak menemukannya? Periksa folder spam atau tunggu beberapa menit sebelum mencoba lagi.
          </Text>
          <PrimaryButton label="Kembali ke login" onPress={() => router.replace('/login')} />
        </ScrollView>
      </SafeAreaView>
    );
  }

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

          <Text style={[styles.title, { color: theme.text }]}>Buat akun SisaBaik</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Gratis. Pilih peran, isi data organisasi, lalu verifikasi email.
          </Text>

          <Text style={[styles.section, { color: theme.text }]}>Saya mendaftar sebagai</Text>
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
                      backgroundColor: selected ? theme.secondary : theme.card,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.roleTitle, { color: theme.text }]}>{item.title}</Text>
                  <Text style={[styles.roleText, { color: theme.textSecondary }]}>{item.text}</Text>
                </Pressable>
              );
            })}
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

          {error ? (
            <Text
              accessibilityRole="alert"
              style={[styles.error, { color: theme.destructiveInk, backgroundColor: theme.destructiveSoft }]}
            >
              {error}
            </Text>
          ) : null}

          <PrimaryButton label="Daftar" onPress={handleSubmit} loading={submitting} />

          <Text style={[styles.footer, { color: theme.textSecondary }]}>
            Sudah punya akun?{' '}
            <Text
              accessibilityRole="link"
              onPress={() => router.replace('/login')}
              style={{ color: theme.text, fontWeight: '700' }}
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
  section: {
    fontFamily,
    fontSize: 14,
    fontWeight: '600',
    marginTop: Spacing.two,
  },
  roles: {
    gap: Spacing.two,
  },
  roleCard: {
    borderWidth: 2,
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  roleTitle: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  roleText: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontFamily,
    fontSize: 14,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  error: {
    fontFamily,
    borderRadius: 12,
    padding: Spacing.three,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    fontFamily,
    fontSize: 14,
    textAlign: 'center',
    marginTop: Spacing.two,
  },
});
