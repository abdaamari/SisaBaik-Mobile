import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { accountStyles } from '@/components/account-header';
import { AppBackground } from '@/components/app-background';
import { Brand } from '@/components/brand';
import { Chip, PrimaryButton, TextField } from '@/components/form';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth, type Role } from '@/lib/auth';
import { orgTypeLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

const OPTIONS = {
  provider: {
    titleId: 'Penyedia makanan',
    titleEn: 'Food Provider',
    textId: 'Berbagi makanan berlebih yang masih layak konsumsi.',
    textEn: 'Share edible surplus food.',
    icon: 'storefront-outline' as const,
    types: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  },
  partner: {
    titleId: 'Mitra penyalur',
    titleEn: 'Distribution Partner',
    textId: 'Menjemput dan menyalurkan makanan ke penerima.',
    textEn: 'Pick up and distribute food to recipients.',
    icon: 'people-outline' as const,
    types: ['LSM', 'Bank Makanan', 'Yayasan', 'Komunitas'],
  },
} as const;

export default function CompleteProfile() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile, refreshProfile } = useAuth();
  const { lang, pick } = useLanguage();
  const [role, setRole] = useState<'provider' | 'partner' | null>(null);
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (status === 'loading') return <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} />;
  if (status === 'signedOut') return <Redirect href="/login" />;
  if (status === 'signedIn' && profile) return <Redirect href={ROLE_HOME[profile.role]} />;

  const submit = async () => {
    const cleanName = organizationName.trim();
    const cleanAddress = address.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (!role) return setError(pick('Pilih peran terlebih dahulu.', 'Please select a role first.'));
    if (cleanName.length < 2 || cleanName.length > 150) {
      return setError(pick('Nama organisasi harus 2–150 karakter.', 'Organization name must be 2–150 characters.'));
    }
    if (cleanAddress.length < 5 || cleanAddress.length > 1000) {
      return setError(pick('Alamat harus 5–1000 karakter.', 'Address must be 5–1000 characters.'));
    }
    if (!cleanPhone) {
      return setError(pick('Nomor telepon wajib diisi.', 'Phone number is required.'));
    }
    if (cleanPhone.length > 30 || !/^[0-9+\s-]+$/.test(cleanPhone) || phoneDigits.length < 8 || phoneDigits.length > 15) {
      return setError(
        pick(
          'Format nomor telepon tidak valid (minimal 8 digit, gunakan angka, spasi, +, atau -).',
          'Invalid phone number format (at least 8 digits, use digits, spaces, +, or -).'
        )
      );
    }

    setSaving(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('complete_google_profile', {
        p_role: role,
        p_name: cleanName,
        p_type: organizationType,
        p_phone: cleanPhone,
        p_address: cleanAddress,
      } as never);
      if (rpcError) throw rpcError;
      const nextRole = data as Role;
      if (!['provider', 'partner', 'admin'].includes(nextRole)) {
        throw new Error(pick('Peran akun tidak valid.', 'Invalid account role.'));
      }
      await refreshProfile();
      router.replace(ROLE_HOME[nextRole]);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : pick('Profil gagal disimpan. Coba lagi.', 'Failed to save profile. Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const roleOptions = role ? OPTIONS[role].types : [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <Brand />
          </View>

          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>
              {pick('Lengkapi profil Anda', 'Complete your profile')}
            </Text>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              {pick(
                'Pilih peran dan isi informasi organisasi untuk mulai menggunakan SisaBaik.',
                'Choose your role and enter your organization details to start using SisaBaik.'
              )}
            </Text>
          </View>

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
              {(['provider', 'partner'] as const).map((item) => {
                const selected = role === item;
                const opt = OPTIONS[item];
                return (
                  <SpringPressable
                    key={item}
                    onPress={() => { setRole(item); setOrganizationType(''); }}
                    scaleTo={0.975}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                    style={[
                      styles.roleCard,
                      {
                        borderColor: selected ? theme.primary : theme.border,
                        backgroundColor: selected ? theme.secondary : theme.muted,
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
                        name={opt.icon}
                        size={20}
                        color={selected ? theme.primaryForeground : theme.primary}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.roleTitle, { color: theme.text }]}>
                        {pick(opt.titleId, opt.titleEn)}
                      </Text>
                      <Text style={[styles.roleDesc, { color: theme.textSecondary }]}>
                        {pick(opt.textId, opt.textEn)}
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
                {pick('Detail organisasi', 'Organization details')}
              </Text>
            </View>

            <TextField
              label={pick('Nama organisasi', 'Organization name')}
              value={organizationName}
              onChangeText={setOrganizationName}
              placeholder={pick('Contoh: Dapur Sejahtera', 'e.g. Sejahtera Kitchen')}
              maxLength={150}
              autoComplete="organization"
            />
            {role ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.text }]}>
                  {pick('Jenis organisasi (opsional)', 'Organization type (optional)')}
                </Text>
                <View style={styles.chips}>
                  {roleOptions.map((item) => (
                    <Chip
                      key={item}
                      label={orgTypeLabel(item, lang)}
                      selected={organizationType === item}
                      onPress={() => setOrganizationType(item)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <TextField
              label={pick('Nomor telepon', 'Phone number')}
              value={phone}
              onChangeText={setPhone}
              placeholder="+62 812-3456-7890"
              maxLength={30}
              keyboardType="phone-pad"
              autoComplete="tel"
            />
            <TextField
              label={pick('Alamat lengkap', 'Full address')}
              value={address}
              onChangeText={setAddress}
              placeholder={pick('Jl. Contoh No. 123, Kota', '123 Example St, City')}
              maxLength={1000}
              autoComplete="street-address"
              multiline
            />
          </View>

          <View style={[styles.noteBox, { backgroundColor: theme.secondary }]}>
            <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
            <Text style={[styles.noteText, { color: theme.secondaryForeground }]}>
              {pick(
                'Akun mitra penyalur perlu diverifikasi admin sebelum dapat mengklaim donasi.',
                'Distribution partner accounts require admin verification before claiming donations.'
              )}
            </Text>
          </View>

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
              <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
              <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <PrimaryButton label={pick('Simpan dan lanjutkan', 'Save and continue')} onPress={submit} loading={saving} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: accountStyles.content,
  brandRow: { alignItems: 'center', marginBottom: 4 },
  header: { gap: Spacing.two },
  title: accountStyles.title,
  description: { fontFamily, fontSize: 15, lineHeight: 22 },

  sectionCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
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
  roleIconBox: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontFamily: jakartaFont('bold'), fontSize: 15.5 },
  roleDesc: { fontFamily, fontSize: 13, lineHeight: 18 },

  field: { gap: Spacing.two },
  label: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, padding: 12 },
  noteText: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13, lineHeight: 18 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 12 },
  error: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 13.5, lineHeight: 19 },
});
