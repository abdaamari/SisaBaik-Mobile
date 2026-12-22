import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { Coin3D } from './coin-3d';
import { HeroCard, HeroGlassStrip } from './hero-card';
import { RollingCounter } from './rolling-counter';
import { VerifiedBadge } from './verified-badge';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  orgTypeLabel,
  roleLabel,
  themeLabel,
  useLanguage,
  type Language,
} from '@/lib/i18n';
import { useNotifications } from '@/lib/notifications';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';
import { Screen } from './screen';
import { SpringPressable } from './spring-pressable';

type DetailRowItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  bg: ThemeColor;
  ink: ThemeColor;
};

export function ProfileScreen() {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { profile, session, signOut } = useAuth();
  const { unreadCount } = useNotifications();
  const { preference, setPreference } = useThemePreference();
  const { lang, locale, setLang, pick } = useLanguage();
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
      bg: 'secondary',
      ink: 'primary',
    },
    {
      icon: 'business-outline',
      label: pick('Organisasi', 'Organization'),
      value: profile.organization_name,
      bg: 'freshSoft',
      ink: 'freshInk',
    },
    ...(profile.organization_type
      ? [
          {
            icon: 'pricetag-outline' as const,
            label: pick('Jenis organisasi', 'Organization type'),
            value: orgTypeLabel(profile.organization_type, lang),
            bg: 'freshSoft' as ThemeColor,
            ink: 'freshInk' as ThemeColor,
          },
        ]
      : []),
    {
      icon: 'mail-outline',
      label: 'Email',
      value: session?.user.email ?? '-',
      bg: 'secondary',
      ink: 'primary',
    },
    ...(profile.phone
      ? [
          {
            icon: 'call-outline' as const,
            label: pick('Telepon', 'Phone'),
            value: profile.phone,
            bg: 'soonSoft' as ThemeColor,
            ink: 'soonInk' as ThemeColor,
          },
        ]
      : []),
    ...(profile.address
      ? [
          {
            icon: 'location-outline' as const,
            label: pick('Alamat', 'Address'),
            value: profile.address,
            bg: 'soonSoft' as ThemeColor,
            ink: 'soonInk' as ThemeColor,
          },
        ]
      : []),
  ];

  const cardSurface = [
    styles.surfaceCard,
    isDark ? styles.surfaceShadowDark : styles.surfaceShadowLight,
    { backgroundColor: theme.card, borderColor: theme.border },
  ];

  return (
    <Screen title={pick('Profil saya', 'My profile')}>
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

          <SpringPressable
            onPress={() => router.push('/edit-profile')}
            scaleTo={0.9}
            haptic="selection"
            accessibilityRole="button"
            accessibilityLabel={pick('Edit profil', 'Edit profile')}
            style={styles.heroEditBtn}
          >
            <Ionicons name="pencil" size={16} color="#FFFFFF" />
          </SpringPressable>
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
                  <RollingCounter
                    value={profile.points}
                    locale={locale}
                    suffix={pick(' poin', ' points')}
                    style={styles.heroStripValue}
                  />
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

      {/* Quick Shortcuts Row */}
      <View style={styles.shortcutsRow}>
        <SpringPressable
          onPress={() => router.push('/leaderboard')}
          scaleTo={0.96}
          haptic="selection"
          accessibilityRole="button"
          style={[styles.shortcutCard, cardSurface]}
        >
          <View style={[styles.shortcutIcon, { backgroundColor: theme.soonSoft }]}>
            <Ionicons name="trophy" size={18} color={theme.soonInk} />
          </View>
          <View style={styles.shortcutCopy}>
            <Text style={[styles.shortcutTitle, { color: theme.text }]} numberOfLines={1}>
              {pick('Pahlawan Pangan', 'Food Heroes')}
            </Text>
            <Text style={[styles.shortcutSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {pick('Lihat podium', 'View podium')}
            </Text>
          </View>
        </SpringPressable>

        <SpringPressable
          onPress={() => router.push('/notifications')}
          scaleTo={0.96}
          haptic="selection"
          accessibilityRole="button"
          style={[styles.shortcutCard, cardSurface]}
        >
          <View style={[styles.shortcutIcon, { backgroundColor: theme.secondary }]}>
            <Ionicons name="notifications" size={18} color={theme.primary} />
            {unreadCount > 0 ? (
              <View style={[styles.shortcutBadge, { backgroundColor: theme.destructive }]}>
                <Text style={styles.shortcutBadgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.shortcutCopy}>
            <Text style={[styles.shortcutTitle, { color: theme.text }]} numberOfLines={1}>
              {pick('Notifikasi', 'Notifications')}
            </Text>
            <Text style={[styles.shortcutSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {unreadCount > 0
                ? pick(`${unreadCount} belum dibaca`, `${unreadCount} unread`)
                : pick('Semua terbaca', 'All caught up')}
            </Text>
          </View>
        </SpringPressable>
      </View>

      {/* Account & Organization Details */}
      <View style={styles.sectionHeaderRow}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>
          {pick('Informasi akun', 'Account details')}
        </Text>
        <SpringPressable
          onPress={() => router.push('/edit-profile')}
          scaleTo={0.94}
          accessibilityRole="button"
          style={[styles.sectionEditPill, { backgroundColor: theme.secondary }]}
        >
          <Ionicons name="create-outline" size={13} color={theme.primary} />
          <Text style={[styles.sectionEditText, { color: theme.primary }]}>
            {pick('Ubah', 'Edit')}
          </Text>
        </SpringPressable>
      </View>
      <View style={[styles.infoCard, cardSurface]}>
        {details.map((item, index) => (
          <View
            key={item.icon}
            style={[
              styles.detailRow,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <View style={[styles.detailIcon, { backgroundColor: theme[item.bg] }]}>
              <Ionicons name={item.icon} size={17} color={theme[item.ink]} />
            </View>
            <View style={styles.detailText}>
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{item.label}</Text>
              <Text style={[styles.detailValue, { color: theme.text }]}>{item.value}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Unified App Preferences Card */}
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>
        {pick('Preferensi aplikasi', 'App preferences')}
      </Text>
      <View style={[styles.prefsCard, cardSurface]}>
        <View style={styles.prefBlock}>
          <View style={styles.prefHeader}>
            <Ionicons name="contrast-outline" size={15} color={theme.textSecondary} />
            <Text style={[styles.prefLabel, { color: theme.textSecondary }]}>
              {pick('Tampilan', 'Appearance')}
            </Text>
          </View>
          <View style={[styles.themeSegment, { backgroundColor: theme.muted }]}>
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
                    size={15}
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

        <View style={[styles.prefDivider, { backgroundColor: theme.border }]} />

        <View style={styles.prefBlock}>
          <View style={styles.prefHeader}>
            <Ionicons name="language-outline" size={15} color={theme.textSecondary} />
            <Text style={[styles.prefLabel, { color: theme.textSecondary }]}>
              {pick('Bahasa', 'Language')}
            </Text>
          </View>
          <View style={[styles.themeSegment, { backgroundColor: theme.muted }]}>
            {(
              [
                { value: 'id', label: 'Indonesia' },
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
      </View>

      {/* Sign Out & Version */}
      <View style={styles.actionsGroup}>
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
        <Text style={[styles.versionCaption, { color: theme.textSecondary }]}>
          SisaBaik Mobile · v1.0.0
        </Text>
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

  heroEditBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surfaceCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
  },
  surfaceShadowLight: {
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
  surfaceShadowDark: {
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
  shortcutsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  shortcutCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
  },
  shortcutIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  shortcutBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutBadgeText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 9.5,
  },
  shortcutCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  shortcutTitle: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },
  shortcutSub: {
    fontFamily,
    fontSize: 11.5,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionEditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sectionEditText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  sectionTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 17,
    letterSpacing: -0.35,
    marginTop: 4,
  },
  infoCard: {
    paddingHorizontal: 15,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12.5,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailText: {
    flex: 1,
    gap: 1.5,
  },
  detailLabel: {
    fontFamily,
    fontSize: 12,
  },
  detailValue: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 14.5,
    lineHeight: 20,
  },
  prefsCard: {
    padding: 14,
    gap: 12,
  },
  prefBlock: {
    gap: 8,
  },
  prefHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  prefLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  prefDivider: {
    height: StyleSheet.hairlineWidth,
  },
  themeSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    gap: 4,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9.5,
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
  versionCaption: {
    fontFamily,
    fontSize: 11.5,
    textAlign: 'center',
    opacity: 0.65,
    marginTop: 2,
  },
});
