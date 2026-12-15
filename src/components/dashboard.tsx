import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { STATUS_LABEL, type Donation, type DonationStatus } from '@/lib/donations';
import { supabase } from '@/lib/supabase';
import { Freshness } from './freshness';
import { ListSkeleton, Screen } from './screen';

const DESCRIPTION = {
  provider: 'Kelola donasi makanan dan pantau poin kebaikan Anda.',
  partner: 'Temukan donasi makanan segar dan pantau pesanan Anda.',
  admin: 'Pantau aktivitas pengguna, donasi, dan penyaluran SisaBaik.',
} as const;

const ROLE_BADGE = {
  provider: 'Penyedia Makanan',
  partner: 'Mitra Penyalur',
  admin: 'Admin SisaBaik',
} as const;

type RecentDonation = Pick<
  Donation,
  'id' | 'food_name' | 'quantity' | 'unit' | 'status' | 'expiry_time' | 'image_url'
>;

type StatItem = {
  label: string;
  value: number;
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
  tone: ToneKey;
};

type ToneKey = 'primary' | 'fresh' | 'soon' | 'urgent' | 'neutral';

function getGreeting(nowMs: number) {
  const hour = new Date(nowMs).getHours();
  if (hour >= 4 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function ScalePressable({
  onPress,
  accessibilityLabel,
  style,
  children,
  scaleTo = 0.965,
}: {
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  scaleTo?: number;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) {
      scale.set(0.985);
    } else {
      scale.set(withTiming(scaleTo, { duration: 90 }));
    }
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      scale.set(1);
    } else {
      scale.set(withSpring(1, { damping: 15, stiffness: 300, mass: 0.7 }));
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={style}
    >
      <Animated.View style={animatedStyle}>{children}</Animated.View>
    </Pressable>
  );
}

export function Dashboard() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const router = useRouter();
  const now = useNow(60_000);
  const { profile, session } = useAuth();
  const role = profile?.role;
  const userId = session?.user.id;

  const { data, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!role || !userId) return { stats: [] as StatItem[], recent: [] as RecentDonation[] };

        const count = async (table: string, filters: Record<string, string | boolean>) => {
          let query = supabase.from(table).select('id', { count: 'exact', head: true });
          for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
          if (role === 'partner' && table === 'donations') {
            query = query.gt('expiry_time', new Date().toISOString());
          }
          const result = await query.abortSignal(signal);
          if (result.error) throw new Error(result.error.message);
          return result.count ?? 0;
        };

        type StatDef = {
          label: string;
          table: string;
          filters: Record<string, string | boolean>;
          icon: keyof typeof Ionicons.glyphMap;
          tone: ToneKey;
        };

        const definitions: StatDef[] =
          role === 'provider'
            ? [
                {
                  label: 'Total donasi',
                  table: 'donations',
                  filters: { provider_id: userId },
                  icon: 'basket',
                  tone: 'primary',
                },
                {
                  label: STATUS_LABEL.available,
                  table: 'donations',
                  filters: { status: 'available', provider_id: userId },
                  icon: 'sparkles',
                  tone: 'fresh',
                },
                {
                  label: STATUS_LABEL.claimed,
                  table: 'donations',
                  filters: { status: 'claimed', provider_id: userId },
                  icon: 'time',
                  tone: 'soon',
                },
                {
                  label: STATUS_LABEL.delivered,
                  table: 'donations',
                  filters: { status: 'delivered', provider_id: userId },
                  icon: 'checkmark-circle',
                  tone: 'primary',
                },
                {
                  label: STATUS_LABEL.cancelled,
                  table: 'donations',
                  filters: { status: 'cancelled', provider_id: userId },
                  icon: 'close-circle',
                  tone: 'urgent',
                },
              ]
            : role === 'partner'
              ? [
                  {
                    label: 'Donasi tersedia',
                    table: 'donations',
                    filters: { status: 'available' },
                    icon: 'basket',
                    tone: 'fresh',
                  },
                  {
                    label: 'Total pesanan',
                    table: 'orders',
                    filters: { partner_id: userId },
                    icon: 'bag-handle',
                    tone: 'primary',
                  },
                  {
                    label: 'Menunggu',
                    table: 'orders',
                    filters: { status: 'pending', partner_id: userId },
                    icon: 'time',
                    tone: 'soon',
                  },
                  {
                    label: 'Sedang dijemput',
                    table: 'orders',
                    filters: { status: 'in_transit', partner_id: userId },
                    icon: 'navigate',
                    tone: 'primary',
                  },
                  {
                    label: 'Selesai',
                    table: 'orders',
                    filters: { status: 'completed', partner_id: userId },
                    icon: 'checkmark-circle',
                    tone: 'fresh',
                  },
                  {
                    label: 'Dibatalkan',
                    table: 'orders',
                    filters: { status: 'cancelled', partner_id: userId },
                    icon: 'close-circle',
                    tone: 'urgent',
                  },
                ]
              : [
                  {
                    label: 'Total pengguna',
                    table: 'profiles',
                    filters: {},
                    icon: 'people',
                    tone: 'primary',
                  },
                  {
                    label: 'Total donasi',
                    table: 'donations',
                    filters: {},
                    icon: 'basket',
                    tone: 'fresh',
                  },
                  {
                    label: 'Menunggu verifikasi',
                    table: 'profiles',
                    filters: { role: 'partner', is_verified: false },
                    icon: 'shield-half',
                    tone: 'soon',
                  },
                  {
                    label: 'Total pesanan',
                    table: 'orders',
                    filters: {},
                    icon: 'bag-handle',
                    tone: 'primary',
                  },
                  {
                    label: 'Penyedia',
                    table: 'profiles',
                    filters: { role: 'provider' },
                    icon: 'storefront',
                    tone: 'neutral',
                  },
                  {
                    label: 'Mitra terverifikasi',
                    table: 'profiles',
                    filters: { role: 'partner', is_verified: true },
                    icon: 'shield-checkmark',
                    tone: 'fresh',
                  },
                  ...Object.entries(STATUS_LABEL).map(([status, label]) => ({
                    label: `Donasi · ${label}`,
                    table: 'donations',
                    filters: { status },
                    icon: 'basket-outline' as const,
                    tone: (status === 'available'
                      ? 'fresh'
                      : status === 'claimed'
                        ? 'soon'
                        : status === 'cancelled'
                          ? 'urgent'
                          : 'primary') as ToneKey,
                  })),
                  ...(['pending', 'in_transit', 'completed', 'cancelled'] as const).map((status, i) => ({
                    label: `Pesanan · ${['Menunggu', 'Dijemput', 'Selesai', 'Dibatalkan'][i]}`,
                    table: 'orders',
                    filters: { status },
                    icon: 'bag-handle-outline' as const,
                    tone: (status === 'completed'
                      ? 'fresh'
                      : status === 'pending'
                        ? 'soon'
                        : status === 'cancelled'
                          ? 'urgent'
                          : 'primary') as ToneKey,
                  })),
                ];

        const statsPromise = Promise.all(
          definitions.map(async (d) => ({
            label: d.label,
            value: await count(d.table, d.filters),
            icon: d.icon,
            tone: d.tone,
            href: (d.table === 'profiles'
              ? {
                  pathname: '/admin/users',
                  params: {
                    role: String(d.filters.role ?? 'all'),
                    verified: String(d.filters.is_verified ?? ''),
                  },
                }
              : {
                  pathname: d.table === 'orders' ? `/${role}/orders` : `/${role}/donations`,
                  params: { status: String(d.filters.status ?? 'all') },
                }) as Href,
          }))
        );

        let query = supabase
          .from('donations')
          .select('id, food_name, quantity, unit, status, expiry_time, image_url')
          .order('created_at', { ascending: false })
          .limit(5);
        if (role === 'provider') query = query.eq('provider_id', userId);
        if (role === 'partner') {
          query = query.eq('status', 'available').gt('expiry_time', new Date().toISOString());
        }

        const [counts, result] = await Promise.all([statsPromise, query.abortSignal(signal)]);
        if (result.error) throw new Error(result.error.message);
        return { stats: counts, recent: result.data as RecentDonation[] };
      },
      [role, userId]
    ),
    { stats: [] as StatItem[], recent: [] as RecentDonation[] }
  );

  if (!profile) return null;

  const greeting = getGreeting(now);
  const heroBg = isDark ? '#17325C' : theme.primary;
  const heroText = '#FFFFFF';
  const heroMuted = 'rgba(255, 255, 255, 0.82)';

  const featuredCount = profile.role === 'admin' ? 3 : 2;
  const featuredStats = data.stats.slice(0, featuredCount);
  const secondaryStats = data.stats.slice(featuredCount);

  const pendingVerificationCount =
    profile.role === 'admin'
      ? data.stats.find((s) => s.label === 'Menunggu verifikasi')?.value ?? 0
      : 0;

  const quickActions: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    subtitle: string;
    tone: ToneKey;
    onPress: () => void;
  }[] =
    profile.role === 'provider'
      ? [
          {
            icon: 'basket',
            label: 'Donasi saya',
            subtitle: 'Kelola stok',
            tone: 'primary',
            onPress: () => router.push('/provider/donations'),
          },
          {
            icon: 'gift',
            label: 'Hadiah & Poin',
            subtitle: `${profile.points} poin`,
            tone: 'soon',
            onPress: () => router.push('/provider/rewards'),
          },
          {
            icon: 'chatbubble-ellipses',
            label: 'Pesan',
            subtitle: 'Mitra & admin',
            tone: 'fresh',
            onPress: () => router.push('/provider/messages'),
          },
          {
            icon: 'person',
            label: 'Profil',
            subtitle: 'Akun penyedia',
            tone: 'neutral',
            onPress: () => router.push('/provider/profile'),
          },
        ]
      : profile.role === 'partner'
        ? [
            {
              icon: 'basket',
              label: 'Donasi',
              subtitle: 'Stok tersedia',
              tone: 'fresh',
              onPress: () => router.push('/partner/donations'),
            },
            {
              icon: 'bag-handle',
              label: 'Pesanan',
              subtitle: 'Pantau ambil',
              tone: 'primary',
              onPress: () => router.push('/partner/orders'),
            },
            {
              icon: 'chatbubble-ellipses',
              label: profile.is_verified ? 'Pesan' : 'Admin',
              subtitle: profile.is_verified ? 'Chat penyedia' : 'Verifikasi',
              tone: 'soon',
              onPress: () => router.push('/partner/messages'),
            },
            {
              icon: 'person',
              label: 'Profil',
              subtitle: 'Akun mitra',
              tone: 'neutral',
              onPress: () => router.push('/partner/profile'),
            },
          ]
        : [
            {
              icon: 'people',
              label: 'Kelola pengguna',
              subtitle: 'Penyedia & mitra',
              tone: 'primary',
              onPress: () => router.push('/admin/users'),
            },
            {
              icon: 'basket',
              label: 'Pantau donasi',
              subtitle: 'Semua donasi aktif',
              tone: 'fresh',
              onPress: () => router.push('/admin/donations'),
            },
            {
              icon: 'bag-handle',
              label: 'Pantau pesanan',
              subtitle: 'Status penyaluran',
              tone: 'primary',
              onPress: () => router.push('/admin/orders'),
            },
            {
              icon: 'gift',
              label: 'Kelola hadiah',
              subtitle: 'Katalog reward',
              tone: 'soon',
              onPress: () => router.push('/admin/rewards'),
            },
            {
              icon: 'ticket',
              label: 'Penukaran hadiah',
              subtitle: 'Klaim poin penyedia',
              tone: 'soon',
              onPress: () => router.push('/admin/redemptions'),
            },
            {
              icon: 'chatbubble-ellipses',
              label: 'Pesan bantuan',
              subtitle: 'Dukungan pengguna',
              tone: 'fresh',
              onPress: () => router.push('/admin/messages'),
            },
          ];

  const heroCta =
    profile.role === 'provider'
      ? {
          icon: 'add-circle' as const,
          label: 'Buat donasi baru',
          onPress: () =>
            router.push({ pathname: '/provider/donations', params: { create: 'true' } }),
        }
      : profile.role === 'partner'
        ? {
            icon: 'compass' as const,
            label: 'Jelajahi donasi tersedia',
            onPress: () => router.push('/partner/donations'),
          }
        : {
            icon: 'shield-checkmark' as const,
            label: 'Tinjau verifikasi mitra',
            onPress: () => router.push('/admin/verification'),
          };

  const getToneColors = (tone: ToneKey) => {
    switch (tone) {
      case 'fresh':
        return { bg: theme.freshSoft, ink: theme.freshInk, accent: theme.fresh };
      case 'soon':
        return { bg: theme.soonSoft, ink: theme.soonInk, accent: theme.soon };
      case 'urgent':
        return { bg: theme.urgentSoft, ink: theme.urgentInk, accent: theme.urgent };
      case 'neutral':
        return { bg: theme.muted, ink: theme.textSecondary, accent: theme.textSecondary };
      case 'primary':
      default:
        return { bg: theme.secondary, ink: theme.secondaryForeground, accent: theme.primary };
    }
  };

  const getStatusBadgeStyle = (status: DonationStatus) => {
    switch (status) {
      case 'available':
        return { bg: theme.freshSoft, ink: theme.freshInk, dot: theme.fresh };
      case 'claimed':
        return { bg: theme.soonSoft, ink: theme.soonInk, dot: theme.soon };
      case 'delivered':
        return { bg: theme.secondary, ink: theme.secondaryForeground, dot: theme.primary };
      case 'cancelled':
        return { bg: theme.urgentSoft, ink: theme.urgentInk, dot: theme.urgent };
    }
  };

  return (
    <Screen
      title="Beranda"
      description={DESCRIPTION[profile.role]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      {error ? (
        <View style={[styles.errorBanner, { backgroundColor: theme.urgentSoft, borderColor: theme.urgent }]}>
          <Ionicons name="alert-circle" size={18} color={theme.urgentInk} />
          <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.urgentInk }]}>
            {error}
          </Text>
        </View>
      ) : null}

      {/* Hero Impact Card */}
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
          viewBox="0 0 360 220"
          preserveAspectRatio="xMaxYMid slice"
          style={StyleSheet.absoluteFill}
        >
          <Circle cx={320} cy={34} r={104} fill="#FFFFFF" fillOpacity={0.09} />
          <Circle cx={334} cy={176} r={78} fill="#FFEBB7" fillOpacity={0.12} />
          <Path
            d="M-20 175 C 70 130, 175 215, 380 140 L 380 230 L -20 230 Z"
            fill="#0A2766"
            fillOpacity={0.22}
          />
        </Svg>

        <View style={styles.heroTop}>
          <View style={styles.heroIdentity}>
            <View style={styles.heroMetaRow}>
              <Text style={[styles.greeting, { color: heroMuted }]}>{greeting}</Text>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{ROLE_BADGE[profile.role]}</Text>
              </View>
            </View>
            <Text style={[styles.organization, { color: heroText }]} numberOfLines={2}>
              {profile.organization_name || profile.full_name || 'SisaBaik'}
            </Text>
          </View>
          <View style={styles.stickerAura}>
            <Image
              source={require('../../assets/images/stiker.png')}
              style={styles.sticker}
              contentFit="contain"
            />
          </View>
        </View>

        {/* Glass Metric Strip inside Hero */}
        <View style={styles.heroMetricStrip}>
          {profile.role === 'provider' ? (
            <>
              <View style={styles.heroMetricLeft}>
                <View style={styles.heroMetricIcon}>
                  <Ionicons name="sparkles" size={16} color="#FFEBB7" />
                </View>
                <View>
                  <Text style={styles.heroMetricLabel}>Poin kebaikan Anda</Text>
                  <Text style={styles.heroMetricValue}>{profile.points} poin</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/provider/rewards')}
                style={({ pressed }) => [styles.heroChipLink, { opacity: pressed ? 0.78 : 1 }]}
              >
                <Text style={styles.heroChipLinkText}>Hadiah</Text>
                <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
              </Pressable>
            </>
          ) : profile.role === 'partner' ? (
            <View style={styles.heroMetricLeft}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: profile.is_verified ? '#81DB9F' : '#F5B93A' },
                ]}
              />
              <View>
                <Text style={styles.heroMetricLabel}>Status akun mitra</Text>
                <Text style={styles.heroMetricValue}>
                  {profile.is_verified ? 'Terverifikasi · Siap klaim' : 'Menunggu verifikasi Admin'}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.heroMetricLeft}>
              <View style={styles.heroMetricIcon}>
                <Ionicons name="shield-checkmark" size={16} color="#FFEBB7" />
              </View>
              <View>
                <Text style={styles.heroMetricLabel}>Antrean verifikasi mitra</Text>
                <Text style={styles.heroMetricValue}>
                  {loading ? 'Memuat…' : `${pendingVerificationCount} mitra menunggu`}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Hero Primary CTA */}
        <ScalePressable onPress={heroCta.onPress} scaleTo={0.97}>
          <View
            style={[
              styles.heroCtaButton,
              isDark && { backgroundColor: theme.primary },
            ]}
          >
            <Ionicons
              name={heroCta.icon}
              size={20}
              color={isDark ? theme.primaryForeground : '#1449B8'}
            />
            <Text
              style={[
                styles.heroCtaText,
                isDark && { color: theme.primaryForeground },
              ]}
            >
              {heroCta.label}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={18}
              color={isDark ? theme.primaryForeground : '#1449B8'}
              style={styles.heroCtaArrow}
            />
          </View>
        </ScalePressable>
      </View>

      {/* Quick Actions */}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          Aksi cepat
        </Text>
      </View>
      <View style={styles.bentoGrid}>
        {quickActions.map((action) => {
          const tone = getToneColors(action.tone);
          return (
            <ScalePressable
              key={action.label}
              onPress={action.onPress}
              accessibilityLabel={`${action.label}, ${action.subtitle}`}
              style={styles.bentoCellWrap}
            >
              <View
                style={[
                  styles.actionCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={[styles.actionIconBox, { backgroundColor: tone.bg }]}>
                  <Ionicons name={action.icon} size={20} color={tone.ink} />
                </View>
                <View style={styles.actionTextGroup}>
                  <Text style={[styles.actionLabel, { color: theme.text }]} numberOfLines={1}>
                    {action.label}
                  </Text>
                  <Text
                    style={[styles.actionSubtitle, { color: theme.textSecondary }]}
                    numberOfLines={1}
                  >
                    {action.subtitle}
                  </Text>
                </View>
              </View>
            </ScalePressable>
          );
        })}
      </View>

      {/* Activity Summary */}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          Ringkasan aktivitas
        </Text>
      </View>
      {loading && !refreshing ? (
        <ListSkeleton />
      ) : (
        <>
          <View style={styles.bentoGrid}>
            {featuredStats.map((item) => {
              const tone = getToneColors(item.tone);
              return (
                <ScalePressable
                  key={item.label}
                  onPress={() => router.push(item.href)}
                  accessibilityLabel={`${item.label}: ${item.value}. Lihat daftar`}
                  style={styles.bentoCellWrap}
                >
                  <View
                    style={[
                      styles.kpiCard,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconBadge, { backgroundColor: tone.bg }]}>
                        <Ionicons name={item.icon} size={17} color={tone.ink} />
                      </View>
                      <Ionicons name="arrow-up-outline" size={16} color={theme.textSecondary} style={styles.kpiArrow} />
                    </View>
                    <Text style={[styles.kpiValue, { color: theme.text }]}>{item.value}</Text>
                    <Text style={[styles.kpiLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </View>
                </ScalePressable>
              );
            })}
          </View>

          {secondaryStats.length > 0 ? (
            <View style={styles.chipsWrap}>
              {secondaryStats.map((item) => {
                const tone = getToneColors(item.tone);
                return (
                  <ScalePressable
                    key={item.label}
                    onPress={() => router.push(item.href)}
                    accessibilityLabel={`${item.label}: ${item.value}. Lihat daftar`}
                    scaleTo={0.95}
                  >
                    <View
                      style={[
                        styles.statChip,
                        { backgroundColor: theme.card, borderColor: theme.border },
                      ]}
                    >
                      <View style={[styles.chipDot, { backgroundColor: tone.accent }]} />
                      <Text style={[styles.chipLabel, { color: theme.textSecondary }]}>
                        {item.label}
                      </Text>
                      <View style={[styles.chipCountBadge, { backgroundColor: tone.bg }]}>
                        <Text style={[styles.chipCountText, { color: tone.ink }]}>
                          {item.value}
                        </Text>
                      </View>
                    </View>
                  </ScalePressable>
                );
              })}
            </View>
          ) : null}
        </>
      )}

      {/* Recent Donations */}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          Donasi terbaru
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/${profile.role}/donations`)}
          style={({ pressed }) => [styles.seeAllButton, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Text style={[styles.seeAllText, { color: theme.primary }]}>Lihat semua</Text>
          <Ionicons name="chevron-forward" size={15} color={theme.primary} />
        </Pressable>
      </View>

      {!loading && !data.recent.length ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={[styles.emptyIconBox, { backgroundColor: theme.secondary }]}>
            <Ionicons name="basket-outline" size={28} color={theme.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>Belum ada donasi</Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            {profile.role === 'provider'
              ? 'Mulai bagikan makanan layak konsumsi agar sampai ke penerima yang membutuhkan.'
              : profile.role === 'partner'
                ? 'Saat ini belum ada donasi tersedia. Tarik ke bawah untuk menyegarkan daftar.'
                : 'Belum ada aktivitas donasi yang tercatat di platform.'}
          </Text>
          {profile.role === 'provider' ? (
            <ScalePressable
              onPress={() =>
                router.push({ pathname: '/provider/donations', params: { create: 'true' } })
              }
            >
              <View style={[styles.emptyCta, { backgroundColor: theme.primary }]}>
                <Ionicons name="add" size={18} color={theme.primaryForeground} />
                <Text style={[styles.emptyCtaText, { color: theme.primaryForeground }]}>
                  Buat donasi pertama
                </Text>
              </View>
            </ScalePressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.recentList}>
        {data.recent.map((d) => {
          const badge = getStatusBadgeStyle(d.status);
          return (
            <ScalePressable
              key={d.id}
              onPress={() =>
                profile.role === 'admin'
                  ? router.push('/admin/donations')
                  : router.push({ pathname: `/${profile.role}/donation/[id]`, params: { id: d.id } })
              }
              accessibilityLabel={`${d.food_name}, ${d.quantity} ${d.unit}, ${STATUS_LABEL[d.status]}`}
            >
              <View
                style={[
                  styles.donationCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={styles.recentRow}>
                  {d.image_url ? (
                    <Image
                      source={d.image_url}
                      cachePolicy="memory-disk"
                      contentFit="cover"
                      style={styles.photo}
                    />
                  ) : (
                    <View style={[styles.photoPlaceholder, { backgroundColor: theme.secondary }]}>
                      <Ionicons name="restaurant-outline" size={24} color={theme.primary} />
                    </View>
                  )}

                  <View style={styles.copy}>
                    <View style={styles.donationTopRow}>
                      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                        {d.food_name}
                      </Text>
                      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
                    </View>

                    <View style={styles.donationMetaRow}>
                      <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                        <View style={[styles.statusPillDot, { backgroundColor: badge.dot }]} />
                        <Text style={[styles.statusPillText, { color: badge.ink }]}>
                          {STATUS_LABEL[d.status]}
                        </Text>
                      </View>
                      <View style={[styles.portionChip, { backgroundColor: theme.muted }]}>
                        <Ionicons name="cube-outline" size={13} color={theme.textSecondary} />
                        <Text style={[styles.portionText, { color: theme.textSecondary }]}>
                          {d.quantity} {d.unit}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {d.status === 'available' ? (
                  <View style={[styles.freshnessWrap, { borderTopColor: theme.border }]}>
                    <Freshness expiry={d.expiry_time} />
                  </View>
                ) : null}
              </View>
            </ScalePressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontFamily: jakartaFont('semibold'),
    fontSize: 13.5,
    lineHeight: 19,
  },

  /* Hero Impact Card */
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
        shadowOpacity: 0.24,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 8,
      },
      default: {
        boxShadow: '0 12px 28px rgba(24, 93, 220, 0.22)',
      },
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
      android: {
        elevation: 8,
      },
      default: {
        boxShadow: '0 12px 28px rgba(0, 0, 0, 0.36)',
      },
    }),
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroIdentity: {
    flex: 1,
    gap: 6,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  greeting: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 13,
  },
  rolePill: {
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
  organization: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 23,
    lineHeight: 29,
    letterSpacing: -0.7,
  },
  stickerAura: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sticker: {
    width: 60,
    height: 60,
  },
  heroMetricStrip: {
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
  heroMetricLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  heroMetricIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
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
  heroMetricLabel: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily,
    fontSize: 12,
  },
  heroMetricValue: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
    marginTop: 1,
  },
  heroChipLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroChipLinkText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  heroCtaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 10,
  },
  heroCtaText: {
    flex: 1,
    color: '#1449B8',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15,
    letterSpacing: -0.2,
  },
  heroCtaArrow: {
    marginLeft: 'auto',
  },

  /* Section Headers */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  heading: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 19,
    letterSpacing: -0.5,
  },
  seeAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  seeAllText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },

  /* Bento Grid & Action Cards */
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  bentoCellWrap: {
    flexBasis: '46%',
    flexGrow: 1,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 20,
    borderWidth: 1,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  actionIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextGroup: {
    flex: 1,
    gap: 2,
  },
  actionLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
    letterSpacing: -0.2,
  },
  actionSubtitle: {
    fontFamily,
    fontSize: 12,
  },

  /* KPI Cards & Status Chips */
  kpiCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  kpiIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiArrow: {
    transform: [{ rotate: '45deg' }],
  },
  kpiValue: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.8,
  },
  kpiLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 13,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 11,
    paddingRight: 7,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chipLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
  },
  chipCountBadge: {
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    alignItems: 'center',
  },
  chipCountText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12,
  },

  /* Recent Donations */
  recentList: {
    gap: 12,
  },
  donationCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    boxShadow: '0 4px 16px rgba(18, 52, 114, 0.04)',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  photo: {
    width: 68,
    height: 68,
    borderRadius: 16,
  },
  photoPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 8,
  },
  donationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 16,
    letterSpacing: -0.3,
  },
  donationMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  portionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  portionText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12,
  },
  freshnessWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 11,
  },

  /* Empty State */
  emptyCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 17,
    letterSpacing: -0.3,
  },
  emptyBody: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 300,
  },
  emptyCta: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
  },
  emptyCtaText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
});
