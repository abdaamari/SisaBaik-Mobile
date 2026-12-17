import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { Coin3D } from './coin-3d';
import { HeroCard, HeroGlassStrip } from './hero-card';
import { VerifiedBadge } from './verified-badge';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  orgTypeLabel,
  roleLabel,
  themeLabel,
  useLanguage,
  type Language,
} from '@/lib/i18n';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';
import { Screen } from './screen';
import { SpringPressable } from './spring-pressable';

type DetailRowItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
};

export function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { profile, session, signOut } = useAuth();
  const { preference, setPreference } = useThemePreference();
  const { lang, setLang, pick } = useLanguage();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (!profile) return null;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setConfirmingSignOut(false);
    } catch {
      Alert.alert(
        pick('Gagal keluar', 'Sign out failed'),
        pick('Tidak bisa keluar dari akun. Coba lagi.', 'Unable to sign out of your account. Please try again.')
      );
    } finally {
      setSigningOut(false);
    }
  };

  const displayName = profile.full_name || profile.organization_name || pick('Pengguna', 'User');
  const initial = displayName.slice(0, 1).toUpperCase();

  const details: DetailRowItem[] = [
    {
      icon: 'at-outline',
      label: 'Username',
      value: profile.username ? `@${profile.username}` : pick('Belum diatur', 'Not set'),
    },
    { icon: 'business-outline', label: pick('Organisasi', 'Organization'), value: profile.organization_name },
    ...(profile.organization_type
      ? [
          {
            icon: 'pricetag-outline' as const,
            label: pick('Jenis organisasi', 'Organization type'),
            value: orgTypeLabel(profile.organization_type, lang),
          },
        ]
      : []),
    { icon: 'mail-outline', label: 'Email', value: session?.user.email ?? '-' },
    ...(profile.phone
      ? [{ icon: 'call-outline' as const, label: pick('Telepon', 'Phone'), value: profile.phone }]
      : []),
    ...(profile.address
      ? [{ icon: 'location-outline' as const, label: pick('Alamat', 'Address'), value: profile.address }]
      : []),
  ];

  return (
    <Screen
      title={pick('Profil saya', 'My profile')}
      description={pick('Kelola informasi akun dan organisasi Anda.', 'Manage your account and organization details.')}
    >
      {/* Hero Profile Card */}
      <HeroCard>
        <View style={styles.identityRow}>
          <View style={styles.avatarRing}>
            {profile.avatar_url ? (
              <Image
                source={profile.avatar_url}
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

          <View style={styles.identityCopy}>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>{roleLabel(profile.role, lang)}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {displayName}
            </Text>
            {profile.username ? (
              <Text style={styles.handle} numberOfLines={1}>
                @{profile.username}
              </Text>
            ) : null}
          </View>
        </View>

        <HeroGlassStrip>
          {profile.role === 'provider' ? (
            <>
              <View style={styles.heroStripLeft}>
                <Coin3D size={30} interactive />
                <View style={styles.heroStripCopy}>
                  <Text style={styles.heroStripLabel} numberOfLines={1}>
                    {pick('Saldo poin kebaikan', 'Goodness points balance')}
                  </Text>
                  <Text style={styles.heroStripValue} numberOfLines={1}>
                    {profile.points} {pick('poin', 'points')}
                  </Text>
                </View>
              </View>
              <SpringPressable
                onPress={() => router.push('/provider/rewards')}
                scaleTo={0.93}
                accessibilityRole="button"
                style={styles.heroStripLink}
              >
                <Text style={styles.heroStripLinkText}>{pick('Hadiah', 'Rewards')}</Text>
                <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
              </SpringPressable>
            </>
          ) : profile.role === 'partner' ? (
            <>
              <View style={styles.heroStripLeft}>
                <VerifiedBadge verified={profile.is_verified} size={34} interactive />
                <View style={styles.heroStripCopy}>
                  <Text style={styles.heroStripLabel} numberOfLines={1}>
                    {pick('Status verifikasi mitra', 'Partner verification status')}
                  </Text>
                  <Text style={styles.heroStripValue} numberOfLines={1}>
                    {profile.is_verified
                      ? pick('Terverifikasi', 'Verified')
                      : pick('Menunggu verifikasi', 'Pending verification')}
                  </Text>
                </View>
              </View>
              <SpringPressable
                onPress={() =>
                  router.push(profile.is_verified ? '/partner/orders' : '/partner/messages')
                }
                scaleTo={0.93}
                accessibilityRole="button"
                style={[
                  styles.heroStripLink,
                  profile.is_verified ? styles.heroStripLinkVerified : styles.heroStripLinkPending,
                ]}
              >
                <Text style={styles.heroStripLinkText}>
                  {profile.is_verified ? pick('Pesanan', 'Orders') : pick('Hubungi', 'Contact')}
                </Text>
                <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
              </SpringPressable>
            </>
          ) : (
            <View style={styles.heroStripLeft}>
              <View style={styles.heroStripIcon}>
                <Ionicons name="shield-checkmark" size={15} color="#FFEBB7" />
              </View>
              <View style={styles.heroStripCopy}>
                <Text style={styles.heroStripLabel} numberOfLines={1}>
                  {pick('Akses peran', 'Role access')}
                </Text>
                <Text style={styles.heroStripValue} numberOfLines={1}>
                  {pick('Administrator SisaBaik', 'SisaBaik Administrator')}
                </Text>
              </View>
            </View>
          )}
        </HeroGlassStrip>
      </HeroCard>

      {/* Account & Organization Details */}
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>
        {pick('Informasi akun', 'Account details')}
      </Text>
      <View
        style={[
          styles.infoCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        {details.map((item, index) => (
          <View
            key={item.icon}
            style={[
              styles.detailRow,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <View style={[styles.detailIcon, { backgroundColor: theme.secondary }]}>
              <Ionicons name={item.icon} size={18} color={theme.primary} />
            </View>
            <View style={styles.detailText}>
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{item.label}</Text>
              <Text style={[styles.detailValue, { color: theme.text }]}>{item.value}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Appearance / Theme Switcher */}
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>
        {pick('Tampilan Aplikasi', 'App Appearance')}
      </Text>
      <View style={[styles.themeCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={[styles.themeSegment, { backgroundColor: theme.muted, borderColor: theme.border }]}>
          {(
            [
              { value: 'system', icon: 'phone-portrait-outline' },
              { value: 'light', icon: 'sunny-outline' },
              { value: 'dark', icon: 'moon-outline' },
            ] as { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap }[]
          ).map((option) => {
            const active = preference === option.value;
            return (
              <SpringPressable
                key={option.value}
                onPress={() => setPreference(option.value)}
                scaleTo={0.94}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, checked: active }}
                style={[
                  styles.themeOption,
                  active && [styles.themeOptionActive, { backgroundColor: theme.card }],
                ]}
              >
                <Ionicons
                  name={option.icon}
                  size={16}
                  color={active ? theme.primary : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.themeOptionText,
                    { color: active ? theme.primary : theme.textSecondary },
                  ]}
                >
                  {themeLabel(option.value, lang)}
                </Text>
              </SpringPressable>
            );
          })}
        </View>
      </View>

      {/* Language Switcher */}
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>
        {pick('Bahasa Aplikasi', 'App Language')}
      </Text>
      <View style={[styles.themeCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={[styles.themeSegment, { backgroundColor: theme.muted, borderColor: theme.border }]}>
          {(
            [
              { value: 'id', label: 'Bahasa Indonesia' },
              { value: 'en', label: 'English' },
            ] as { value: Language; label: string }[]
          ).map((option) => {
            const active = lang === option.value;
            return (
              <SpringPressable
                key={option.value}
                onPress={() => setLang(option.value)}
                scaleTo={0.94}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, checked: active }}
                style={[
                  styles.themeOption,
                  active && [styles.themeOptionActive, { backgroundColor: theme.card }],
                ]}
              >
                <Ionicons
                  name="language-outline"
                  size={16}
                  color={active ? theme.primary : theme.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.themeOptionText,
                    { color: active ? theme.primary : theme.textSecondary },
                  ]}
                >
                  {option.label}
                </Text>
              </SpringPressable>
            );
          })}
        </View>
      </View>

      {/* Actions */}
      <View style={styles.actionsGroup}>
        <SpringPressable
          onPress={() => router.push('/edit-profile')}
          scaleTo={0.97}
          haptic="impact"
          accessibilityRole="button"
          style={[styles.primaryAction, { backgroundColor: theme.primary }]}
        >
          <Ionicons name="create-outline" size={19} color={theme.primaryForeground} />
          <Text style={[styles.primaryActionLabel, { color: theme.primaryForeground }]}>
            {pick('Edit profil', 'Edit profile')}
          </Text>
        </SpringPressable>

        <SpringPressable
          onPress={() => setConfirmingSignOut(true)}
          scaleTo={0.97}
          accessibilityRole="button"
          style={[
            styles.signOutButton,
            {
              backgroundColor: theme.destructiveSoft,
              borderColor: theme.destructiveSoft,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={19} color={theme.destructiveInk} />
          <Text style={[styles.signOutLabel, { color: theme.destructiveInk }]}>
            {pick('Keluar dari akun', 'Sign out')}
          </Text>
        </SpringPressable>
      </View>

      <ConfirmSheet
        visible={confirmingSignOut}
        tone="danger"
        icon="log-out-outline"
        title={pick('Keluar dari akun?', 'Sign out of your account?')}
        subtitle={session?.user.email ?? displayName}
        bullets={[
          {
            icon: 'lock-closed-outline',
            text: pick(
              'Anda perlu masuk kembali dengan email atau Google untuk mengakses SisaBaik.',
              'You will need to sign in again with email or Google to access SisaBaik.'
            ),
          },
        ]}
        confirmLabel={pick('Ya, keluar sekarang', 'Yes, sign out')}
        cancelLabel={pick('Batal', 'Cancel')}
        loading={signingOut}
        onConfirm={handleSignOut}
        onClose={() => setConfirmingSignOut(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  avatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    padding: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 59,
    height: 59,
    borderRadius: 29.5,
  },
  avatarFallback: {
    width: 59,
    height: 59,
    borderRadius: 29.5,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 24,
  },
  identityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  rolePillText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  name: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 19.5,
    lineHeight: 24.5,
    letterSpacing: -0.5,
  },
  handle: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
  },
  heroStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  heroStripCopy: {
    flex: 1,
    minWidth: 0,
  },
  heroStripIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStripLabel: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily,
    fontSize: 11,
  },
  heroStripValue: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
    marginTop: 0.5,
  },
  heroStripLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroStripLinkVerified: {
    backgroundColor: 'rgba(52, 211, 153, 0.24)',
    borderColor: 'rgba(110, 231, 183, 0.5)',
  },
  heroStripLinkPending: {
    backgroundColor: 'rgba(251, 191, 36, 0.24)',
    borderColor: 'rgba(253, 224, 71, 0.48)',
  },
  heroStripLinkText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },

  sectionTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 18,
    letterSpacing: -0.4,
    marginTop: 4,
  },
  infoCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    paddingHorizontal: 16,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
  },
  detailIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailText: {
    flex: 1,
    gap: 2,
  },
  detailLabel: {
    fontFamily,
    fontSize: 12.5,
  },
  detailValue: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 15,
    lineHeight: 21,
  },
  themeCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 10,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  themeSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  themeOptionActive: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 6px rgba(14, 36, 71, 0.08)' },
    }),
  },
  themeOptionText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
  },

  actionsGroup: {
    gap: 10,
    marginTop: 2,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: Spacing.three,
  },
  primaryActionLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15.5,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
  },
  signOutLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
  },
});
