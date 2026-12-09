import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip, PrimaryButton, TextField } from '@/components/form';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

const ORGANIZATION_TYPES: Record<string, string[]> = {
  provider: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  partner: ['LSM', 'Bank Makanan', 'Yayasan', 'Komunitas'],
};

export default function EditProfile() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile, session, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [organizationName, setOrganizationName] = useState(profile?.organization_name ?? '');
  const [organizationType, setOrganizationType] = useState(profile?.organization_type ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (status === 'signedOut') {
    return <Redirect href="/login" />;
  }
  if (!profile || !session) return null;

  const types = ORGANIZATION_TYPES[profile.role] ?? [];

  const handleSave = async () => {
    if (organizationName.trim().length < 2) {
      setError('Nama organisasi minimal 2 karakter.');
      return;
    }
    const cleanPhone = phone.trim();
    if (cleanPhone !== '' && !/^[0-9+\s-]+$/.test(cleanPhone)) {
      setError('Format nomor telepon tidak valid. Gunakan angka, spasi, +, atau -.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          organization_name: organizationName.trim(),
          organization_type: organizationType || null,
          phone: cleanPhone || null,
          address: address.trim() || null,
        })
        .eq('id', session.user.id);
      if (updateError) throw updateError;

      await refreshProfile();
      router.back();
    } catch (nextError) {
      Alert.alert('Gagal menyimpan', nextError instanceof Error ? nextError.message : 'Coba lagi.');
    } finally {
      setSaving(false);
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

          <Text style={[styles.title, { color: theme.text }]}>Edit profil</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Perubahan nama organisasi dan kontak langsung terlihat oleh mitra atau penyedia lain.
          </Text>

          <TextField
            label="Nama lengkap"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Nama Anda"
            accessibilityLabel="Nama lengkap"
            autoCapitalize="words"
          />

          <TextField
            label="Nama organisasi"
            value={organizationName}
            onChangeText={setOrganizationName}
            placeholder="Nama organisasi"
            accessibilityLabel="Nama organisasi"
          />

          {types.length ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.text }]}>Jenis organisasi</Text>
              <View style={styles.chips}>
                {types.map((type) => (
                  <Chip
                    key={type}
                    label={type}
                    selected={organizationType === type}
                    onPress={() => setOrganizationType(type)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <TextField
            label="Nomor telepon"
            value={phone}
            onChangeText={setPhone}
            placeholder="0812xxxxxxx"
            accessibilityLabel="Nomor telepon"
            keyboardType="phone-pad"
          />

          <TextField
            label="Alamat"
            value={address}
            onChangeText={setAddress}
            placeholder="Alamat lengkap"
            accessibilityLabel="Alamat"
            multiline
          />

          {error ? (
            <Text
              accessibilityRole="alert"
              style={[styles.error, { color: theme.destructiveInk, backgroundColor: theme.destructiveSoft }]}
            >
              {error}
            </Text>
          ) : null}

          <PrimaryButton label="Simpan perubahan" onPress={handleSave} loading={saving} />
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
});
