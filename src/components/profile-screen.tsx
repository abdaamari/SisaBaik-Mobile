import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hapticSelection } from '@/lib/haptics';
import {
  orgTypeLabel,
  roleLabel,
  themeLabel,
  useLanguage,
  type Language,
} from '@/lib/i18n';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';
import { Screen } from './screen';

type DetailRowItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
};

export function ProfileScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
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
  const heroBg = isDark ? '#17325C' : theme.primary;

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
      <View
        style={[
          styles.heroCard,
          { backgroundColor: heroBg },
          isDark ? styles.heroShadowDark : styles.heroShadowLight,
        ]}
      >
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 360 200"
          preserveAspectRatio="xMaxYMid slice"
          style={StyleSheet.absoluteFill}
        >
          <Circle cx={318} cy={30} r={92} fill="#FFFFFF" fillOpacity={0.09} />
          <Circle cx={40} cy={176} r={70} fill="#FFEBB7" fillOpacity={0.11} />
          <Path
            d="M-10 156 C 85 120, 195 190, 370 128 L 370 210 L -10 210 Z"
            fill="#0A2766"
            fillOpacity={0.22}
          />
        </Svg>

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
            <Text style={styles.name} numberOfLines={2}>
              {displayName}
            </Text>
            {profile.username ? (
              <Text style={styles.handle} numberOfLines={1}>
                @{profile.username}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.heroStrip}>
          {profile.role === 'provider' ? (
            <>
              <View style={styles.heroStripLeft}>
                <View style={styles.heroStripIcon}>
                  <Ionicons name="sparkles" size={16} color="#FFEBB7" />
                </View>
                <View>
                  <Text style={styles.heroStripLabel}>
                    {pick('Saldo poin kebaikan', 'Goodness points balance')}
                  </Text>
                  <Text style={styles.heroStripValue}>
                    {profile.points} {pick('poin', 'points')}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => router.push('/provider/rewards')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.heroStripLink, { opacity: pressed ? 0.78 : 1 }]}
              >
                <Text style={styles.heroStripLinkText}>{pick('Hadiah', 'Rewards')}</Text>
                <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
              </Pressable>
            </>
          ) : profile.role === 'partner' ? (
            <View style={styles.heroStripLeft}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: profile.is_verified ? '#81DB9F' : '#F5B93A' },
                ]}
              />
              <View>
                <Text style={styles.heroStripLabel}>
                  {pick('Status verifikasi mitra', 'Partner verification status')}
                </Text>
                <Text style={styles.heroStripValue}>
                  {profile.is_verified
                    ? pick('Terverifikasi', 'Verified')
                    : pick('Menunggu verifikasi Admin', 'Pending Admin verification')}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.heroStripLeft}>
              <View style={styles.heroStripIcon}>
                <Ionicons name="shield-checkmark" size={16} color="#FFEBB7" />
              </View>
              <View>
                <Text style={styles.heroStripLabel}>{pick('Akses peran', 'Role access')}</Text>
                <Text style={styles.heroStripValue}>
                  {pick('Administrator SisaBaik', 'SisaBaik Administrator')}
                </Text>
              </View>
            </View>
          )}
        </View>
      </View>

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
              <Pressable
                key={option.value}
                onPress={() => {
                  hapticSelection();
                  setPreference(option.value);
                }}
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
              </Pressable>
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
              <Pressable
                key={option.value}
                onPress={() => {
                  hapticSelection();
                  setLang(option.value);
                }}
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
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Actions */}
      <View style={styles.actionsGroup}>
        <Pressable
          onPress={() => router.push('/edit-profile')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryAction,
            { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Ionicons name="create-outline" size={19} color={theme.primaryForeground} />
          <Text style={[styles.primaryActionLabel, { color: theme.primaryForeground }]}>
            {pick('Edit profil', 'Edit profile')}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setConfirmingSignOut(true)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.signOutButton,
            {
              backgroundColor: theme.destructiveSoft,
              borderColor: theme.destructiveSoft,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={19} color={theme.destructiveInk} />
          <Text style={[styles.signOutLabel, { color: theme.destructiveInk }]}>
            {pick('Keluar dari akun', 'Sign out')}
          </Text>
        </Pressable>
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
  heroCard: {
    borderRadius: 26,
    padding: 20,
    gap: 16,
    overflow: 'hidden',
  },
  heroShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#134DAF',
        shadowOpacity: 0.22,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
      },
      android: { elevation: 8 },
      default: { boxShadow: '0 12px 28px rgba(24, 93, 220, 0.22)' },
    }),
  },
  heroShadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.36,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
      },
      android: { elevation: 8 },
      default: { boxShadow: '0 12px 28px rgba(0, 0, 0, 0.36)' },
    }),
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  avatarRing: {
    width: 74,
    height: 74,
    borderRadius: 37,
    padding: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  avatarFallback: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 28,
  },
  identityCopy: {
    flex: 1,
    gap: 4,
  },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rolePillText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11,
    letterSpacing: 0.2,
  },
  name: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  handle: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: jakartaFont('semibold'),
    fontSize: 13.5,
  },
  heroStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  heroStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  heroStripIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    marginHorizontal: 6,
  },
  heroStripLabel: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily,
    fontSize: 12,
  },
  heroStripValue: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
  },
  heroStripLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroStripLinkText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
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
