import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { accountStyles } from '@/components/account-header';
import { AppBackground } from '@/components/app-background';
import { Chip, TextField } from '@/components/form';
import { HeroCard } from '@/components/hero-card';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { validUsername } from '@/lib/feature-rules';
import { orgTypeLabel, useLanguage } from '@/lib/i18n';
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
  const isDark = useColorScheme() === 'dark';
  const toast = useToast();
  const router = useRouter();
  const { status, profile, session, refreshProfile } = useAuth();
  const { lang, pick } = useLanguage();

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
      setError(
        pick(
          'Username harus 3–24 karakter: huruf kecil, angka, atau underscore.',
          'Username must be 3–24 characters: lowercase letters, numbers, or underscores.'
        )
      );
      return;
    }
    if (
      fullName.trim().length > 100 ||
      organizationName.trim().length > 120 ||
      phone.trim().length > 40 ||
      address.trim().length > 300
    ) {
      setError(
        pick(
          'Nama maksimal 100, organisasi 120, telepon 40, dan alamat 300 karakter.',
          'Maximum lengths: name 100, organization 120, phone 40, and address 300 characters.'
        )
      );
      return;
    }
    if (organizationName.trim().length < 2) {
      setError(pick('Nama organisasi minimal 2 karakter.', 'Organization name must be at least 2 characters.'));
      return;
    }
    const cleanPhone = phone.trim();
    if (cleanPhone !== '' && !/^[0-9+\s-]+$/.test(cleanPhone)) {
      setError(
        pick(
          'Format nomor telepon tidak valid. Gunakan angka, spasi, +, atau -.',
          'Invalid phone number format. Use digits, spaces, +, or -.'
        )
      );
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
            ? pick('Username sudah digunakan. Pilih username lain.', 'Username is already taken. Choose another username.')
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
        Alert.alert(
          pick('Profil tersimpan', 'Profile saved'),
          pick('Tampilan profil akan diperbarui saat dimuat ulang.', 'Your profile view will update when reloaded.')
        )
      );
      toast.show({
        title: pick('Profil diperbarui', 'Profile updated'),
        tone: 'success',
      });
      router.back();
    } catch (nextError) {
      if (uploadedPath) await supabase.storage.from(IMAGE_BUCKET).remove([uploadedPath]);
      Alert.alert(
        pick('Gagal menyimpan', 'Failed to save'),
        nextError instanceof Error ? nextError.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePickPhoto = async () => {
    try {
      const image = await pickImage();
      if (image) {
        setPhoto(image);
        setRemovePhoto(false);
      }
    } catch (cause) {
      Alert.alert(
        pick('Foto tidak dapat dipilih', 'Unable to select photo'),
        cause instanceof Error ? cause.message : pick('Coba lagi.', 'Please try again.')
      );
    }
  };

  const cardSurface = [
    styles.sectionCard,
    isDark ? styles.cardShadowDark : styles.cardShadowLight,
    { backgroundColor: theme.card, borderColor: theme.border },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topBar}>
            <SpringPressable
              onPress={() => router.back()}
              scaleTo={0.9}
              accessibilityRole="button"
              accessibilityLabel={pick('Kembali', 'Back')}
              style={[styles.back, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </SpringPressable>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: theme.text }]}>{pick('Edit profil', 'Edit profile')}</Text>
            </View>
          </View>

          {/* Hero Avatar Preview Card */}
          <HeroCard>
            <View style={styles.heroAvatarRow}>
              <SpringPressable
                onPress={handlePickPhoto}
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityLabel={pick('Ganti foto profil', 'Change profile photo')}
                style={styles.avatarTapWrap}
              >
                <View style={styles.avatarRing}>
                  {previewUri ? (
                    <Image
                      source={{ uri: previewUri }}
                      contentFit="cover"
                      style={styles.avatar}
                      accessibilityLabel={pick('Foto profil', 'Profile photo')}
                    />
                  ) : (
                    <View style={styles.avatarFallback}>
                      <Text style={styles.initial}>{initial}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.avatarCameraBadge}>
                  <Ionicons name="camera" size={13} color="#1449B8" />
                </View>
              </SpringPressable>

              <View style={styles.heroPreviewCopy}>
                <Text style={styles.heroPreviewName} numberOfLines={1}>
                  {fullName.trim() || organizationName.trim() || pick('Pengguna', 'User')}
                </Text>
                <Text style={styles.heroPreviewHandle} numberOfLines={1}>
                  {username.trim() ? `@${username.trim().toLowerCase()}` : pick('Atur username Anda', 'Set your username')}
                </Text>
                <View style={styles.avatarActions}>
                  <SpringPressable
                    accessibilityRole="button"
                    scaleTo={0.94}
                    onPress={handlePickPhoto}
                    style={styles.heroPhotoBtnPrimary}
                  >
                    <Ionicons name="images-outline" size={14} color="#1449B8" />
                    <Text style={styles.heroPhotoBtnPrimaryText}>
                      {previewUri ? pick('Ganti foto', 'Change photo') : pick('Pilih foto', 'Choose photo')}
                    </Text>
                  </SpringPressable>

                  {previewUri ? (
                    <SpringPressable
                      accessibilityRole="button"
                      scaleTo={0.94}
                      onPress={() => {
                        setPhoto(null);
                        setRemovePhoto(true);
                      }}
                      style={styles.heroPhotoBtnDanger}
                    >
                      <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.heroPhotoBtnDangerText}>
                        {pick('Hapus', 'Remove')}
                      </Text>
                    </SpringPressable>
                  ) : null}
                </View>
              </View>
            </View>
          </HeroCard>

          {/* Identity Card */}
          <View style={cardSurface}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionIcon, { backgroundColor: theme.secondary }]}>
                <Ionicons name="person-outline" size={16} color={theme.primary} />
              </View>
              <Text style={[styles.sectionHeading, { color: theme.text }]}>
                {pick('Identitas akun', 'Account identity')}
              </Text>
            </View>
            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              maxLength={24}
            />
            <TextField
              label={pick('Nama lengkap', 'Full name')}
              value={fullName}
              onChangeText={setFullName}
              placeholder={pick('Nama Anda', 'Your name')}
              accessibilityLabel={pick('Nama lengkap', 'Full name')}
              autoCapitalize="words"
            />
          </View>

          {/* Organization & Contact Card */}
          <View style={cardSurface}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionIcon, { backgroundColor: theme.freshSoft }]}>
                <Ionicons name="business-outline" size={16} color={theme.freshInk} />
              </View>
              <Text style={[styles.sectionHeading, { color: theme.text }]}>
                {pick('Organisasi & kontak', 'Organization & contact')}
              </Text>
            </View>
            <TextField
              label={pick('Nama organisasi', 'Organization name')}
              value={organizationName}
              onChangeText={setOrganizationName}
              placeholder={pick('Nama organisasi', 'Organization name')}
              accessibilityLabel={pick('Nama organisasi', 'Organization name')}
            />

            {types.length ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.text }]}>
                  {pick('Jenis organisasi', 'Organization type')}
                </Text>
                <View style={styles.chips}>
                  {types.map((type) => (
                    <Chip
                      key={type}
                      label={orgTypeLabel(type, lang)}
                      selected={organizationType === type}
                      onPress={() => setOrganizationType(type)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <TextField
              label={pick('Nomor telepon', 'Phone number')}
              value={phone}
              onChangeText={setPhone}
              placeholder="0812xxxxxxx"
              accessibilityLabel={pick('Nomor telepon', 'Phone number')}
              keyboardType="phone-pad"
            />

            <TextField
              label={pick('Alamat', 'Address')}
              value={address}
              onChangeText={setAddress}
              placeholder={pick('Alamat lengkap', 'Full address')}
              accessibilityLabel={pick('Alamat', 'Address')}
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

          <SpringPressable
            onPress={handleSave}
            disabled={saving}
            scaleTo={0.97}
            haptic="impact"
            accessibilityRole="button"
            style={[styles.saveBtn, { backgroundColor: theme.primary, opacity: saving ? 0.6 : 1 }]}
          >
            {saving ? (
              <ActivityIndicator color={theme.primaryForeground} size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color={theme.primaryForeground} />
                <Text style={[styles.saveBtnText, { color: theme.primaryForeground }]}>
                  {pick('Simpan perubahan', 'Save changes')}
                </Text>
              </>
            )}
          </SpringPressable>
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
  sectionCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  cardShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#10347A',
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
      default: { boxShadow: '0 4px 14px rgba(16, 52, 122, 0.05)' },
    }),
  },
  cardShadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.26,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 3 },
      default: { boxShadow: '0 4px 14px rgba(0, 0, 0, 0.26)' },
    }),
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 2,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  heroAvatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarTapWrap: {
    position: 'relative',
  },
  avatarRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    padding: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 28,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#0A2463',
        shadowOpacity: 0.25,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 3 },
      default: { boxShadow: '0 2px 6px rgba(10, 36, 99, 0.25)' },
    }),
  },
  heroPreviewCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  heroPreviewName: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 18,
    letterSpacing: -0.35,
  },
  heroPreviewHandle: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
  },
  avatarActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  heroPhotoBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  heroPhotoBtnPrimaryText: {
    color: '#1449B8',
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  heroPhotoBtnDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(248, 113, 113, 0.28)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(254, 202, 202, 0.5)',
  },
  heroPhotoBtnDangerText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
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
