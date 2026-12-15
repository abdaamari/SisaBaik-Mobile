import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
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

import { accountStyles } from '@/components/account-header';
import { Chip, TextField } from '@/components/form';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { validUsername } from '@/lib/feature-rules';
import { IMAGE_BUCKET, pickImage, removeProfileImage, uploadImage } from '@/lib/images';
import { supabase } from '@/lib/supabase';

const ORGANIZATION_TYPES: Record<string, string[]> = {
  provider: ['Restoran', 'Katering', 'Toko Roti', 'Hotel', 'Kantin'],
  partner: ['LSM', 'Bank Makanan', 'Yayasan', 'Komunitas'],
};

export default function EditProfile() {
  const { status, profile, session } = useAuth();
  if (status === 'signedOut') return <Redirect href="/login" />;
  if (status === 'no-profile') return <Redirect href="/complete-profile" />;
  if (!profile || !session) return null;
  return <ProfileEditor key={session.user.id} />;
}

function ProfileEditor() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile, session, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof pickImage>>>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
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
  const previewUri = photo?.uri ?? (!removePhoto ? profile.avatar_url : null);
  const initial = (fullName || organizationName || 'S').slice(0, 1).toUpperCase();

  const handleSave = async () => {
    if (saving) return;
    if (!validUsername(username.trim().toLowerCase())) {
      setError('Username harus 3–24 karakter: huruf kecil, angka, atau underscore.');
      return;
    }
    if (
      fullName.trim().length > 100 ||
      organizationName.trim().length > 120 ||
      phone.trim().length > 40 ||
      address.trim().length > 300
    ) {
      setError('Nama maksimal 100, organisasi 120, telepon 40, dan alamat 300 karakter.');
      return;
    }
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
    let uploadedPath: string | null = null;
    try {
      let avatarUrl = removePhoto ? null : profile.avatar_url;
      if (photo) {
        const uploaded = await uploadImage(photo, `${session.user.id}/profiles`);
        uploadedPath = uploaded.path;
        avatarUrl = uploaded.url;
      }
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          username: username.trim().toLowerCase(),
          avatar_url: avatarUrl,
          full_name: fullName.trim() || null,
          organization_name: organizationName.trim(),
          organization_type: organizationType || null,
          phone: cleanPhone || null,
          address: address.trim() || null,
        })
        .eq('id', session.user.id)
        .select('id')
        .single();
      if (updateError) {
        throw new Error(
          updateError.code === '23505'
            ? 'Username sudah digunakan. Pilih username lain.'
            : updateError.message
        );
      }
      uploadedPath = null;
      if (profile.avatar_url && profile.avatar_url !== avatarUrl) {
        await removeProfileImage(profile.avatar_url, session.user.id).catch(() =>
          console.warn('Foto lama belum dapat dibersihkan.')
        );
      }
      await refreshProfile().catch(() =>
        Alert.alert('Profil tersimpan', 'Tampilan profil akan diperbarui saat dimuat ulang.')
      );
      router.back();
    } catch (nextError) {
      if (uploadedPath) await supabase.storage.from(IMAGE_BUCKET).remove([uploadedPath]);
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
              style={({ pressed }) => [
                styles.back,
                { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: theme.text }]}>Edit profil</Text>
            </View>
          </View>

          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Perubahan nama organisasi dan kontak langsung terlihat oleh mitra atau penyedia lain.
          </Text>

          {/* Avatar Card */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.avatarSection}>
              <View style={[styles.avatarRing, { borderColor: theme.secondary }]}>
                {previewUri ? (
                  <Image
                    source={{ uri: previewUri }}
                    contentFit="cover"
                    style={styles.avatar}
                    accessibilityLabel="Foto profil"
                  />
                ) : (
                  <View style={[styles.avatarFallback, { backgroundColor: theme.primary }]}>
                    <Text style={[styles.initial, { color: theme.primaryForeground }]}>{initial}</Text>
                  </View>
                )}
              </View>
              <View style={styles.avatarActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={async () => {
                    try {
                      const image = await pickImage();
                      if (image) {
                        setPhoto(image);
                        setRemovePhoto(false);
                      }
                    } catch (cause) {
                      Alert.alert('Foto tidak dapat dipilih', cause instanceof Error ? cause.message : 'Coba lagi.');
                    }
                  }}
                  style={({ pressed }) => [
                    styles.avatarBtn,
                    { backgroundColor: theme.secondary, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Ionicons name="camera-outline" size={16} color={theme.primary} />
                  <Text style={[styles.avatarBtnText, { color: theme.primary }]}>
                    {previewUri ? 'Ganti foto' : 'Pilih foto'}
                  </Text>
                </Pressable>

                {previewUri ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setPhoto(null);
                      setRemovePhoto(true);
                    }}
                    style={({ pressed }) => [
                      styles.avatarBtn,
                      { backgroundColor: theme.destructiveSoft, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Ionicons name="trash-outline" size={16} color={theme.destructiveInk} />
                    <Text style={[styles.avatarBtnText, { color: theme.destructiveInk }]}>Hapus</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          {/* Identity Card */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>IDENTITAS AKUN</Text>
            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              maxLength={24}
            />
            <TextField
              label="Nama lengkap"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Nama Anda"
              accessibilityLabel="Nama lengkap"
              autoCapitalize="words"
            />
          </View>

          {/* Organization & Contact Card */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>ORGANISASI & KONTAK</Text>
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
          </View>

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: theme.destructiveSoft }]}>
              <Ionicons name="alert-circle" size={18} color={theme.destructiveInk} />
              <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.saveBtn,
              { backgroundColor: theme.primary, opacity: saving ? 0.6 : pressed ? 0.85 : 1 },
            ]}
          >
            {saving ? (
              <ActivityIndicator color={theme.primaryForeground} size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color={theme.primaryForeground} />
                <Text style={[styles.saveBtnText, { color: theme.primaryForeground }]}>
                  Simpan perubahan
                </Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: accountStyles.content,
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { flex: 1 },
  title: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.7,
  },
  description: {
    fontFamily,
    fontSize: 14,
    lineHeight: 21,
  },
  sectionCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  sectionLabel: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11,
    letterSpacing: 0.7,
  },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  avatarFallback: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 30,
  },
  avatarActions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  avatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
  },
  avatarBtnText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },
  field: { gap: Spacing.two },
  label: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 13,
  },
  error: {
    flex: 1,
    fontFamily: jakartaFont('semibold'),
    fontSize: 13.5,
    lineHeight: 19,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    marginTop: 4,
  },
  saveBtnText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15.5,
  },
});
