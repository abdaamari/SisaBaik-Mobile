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
import { Coin3D } from './coin-3d';
import { JellySticker } from './jelly-sticker';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { type Donation, type DonationStatus } from '@/lib/donations';
import { statusLabel, unitLabel, useLanguage, type Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { Freshness } from './freshness';
import { ListSkeleton, Screen } from './screen';

type RecentDonation = Pick<
  Donation,
  'id' | 'food_name' | 'quantity' | 'unit' | 'status' | 'expiry_time' | 'image_url'
>;

type StatItem = {
  key: string;
  value: number;
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
  tone: ToneKey;
};

type ToneKey = 'primary' | 'fresh' | 'soon' | 'urgent' | 'neutral';

const DONATION_STATUSES: DonationStatus[] = ['available', 'claimed', 'delivered', 'cancelled'];

function statLabel(key: string, lang: Language): string {
  switch (key) {
    case 'total_donations':
      return lang === 'en' ? 'Total donations' : 'Total donasi';
    case 'donation_available':
      return statusLabel('available', lang);
    case 'donation_claimed':
      return statusLabel('claimed', lang);
    case 'donation_delivered':
      return statusLabel('delivered', lang);
    case 'donation_cancelled':
      return statusLabel('cancelled', lang);
    case 'available_donations':
      return lang === 'en' ? 'Available donations' : 'Donasi tersedia';
    case 'total_orders':
      return lang === 'en' ? 'Total orders' : 'Total pesanan';
    case 'order_pending':
      return lang === 'en' ? 'Pending' : 'Menunggu';
    case 'order_in_transit':
      return lang === 'en' ? 'Picking up' : 'Sedang dijemput';
    case 'order_completed':
      return lang === 'en' ? 'Completed' : 'Selesai';
    case 'order_cancelled':
      return lang === 'en' ? 'Cancelled' : 'Dibatalkan';
    case 'total_users':
      return lang === 'en' ? 'Total users' : 'Total pengguna';
    case 'pending_verification':
      return lang === 'en' ? 'Pending verification' : 'Menunggu verifikasi';
    case 'providers':
      return lang === 'en' ? 'Providers' : 'Penyedia';
    case 'verified_partners':
      return lang === 'en' ? 'Verified partners' : 'Mitra terverifikasi';
    case 'admin_donation_available':
      return `${lang === 'en' ? 'Donations' : 'Donasi'} · ${statusLabel('available', lang)}`;
    case 'admin_donation_claimed':
      return `${lang === 'en' ? 'Donations' : 'Donasi'} · ${statusLabel('claimed', lang)}`;
    case 'admin_donation_delivered':
      return `${lang === 'en' ? 'Donations' : 'Donasi'} · ${statusLabel('delivered', lang)}`;
    case 'admin_donation_cancelled':
      return `${lang === 'en' ? 'Donations' : 'Donasi'} · ${statusLabel('cancelled', lang)}`;
    case 'admin_order_pending':
      return lang === 'en' ? 'Orders · Pending' : 'Pesanan · Menunggu';
    case 'admin_order_in_transit':
      return lang === 'en' ? 'Orders · Picking up' : 'Pesanan · Dijemput';
    case 'admin_order_completed':
      return lang === 'en' ? 'Orders · Completed' : 'Pesanan · Selesai';
    case 'admin_order_cancelled':
      return lang === 'en' ? 'Orders · Cancelled' : 'Pesanan · Dibatalkan';
    default:
      return key;
  }
}

function getGreeting(nowMs: number, lang: Language) {
  const hour = new Date(nowMs).getHours();
  if (lang === 'en') {
    if (hour >= 4 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 18) return 'Good afternoon';
    return 'Good evening';
  }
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
  const { lang, pick } = useLanguage();
  const role = profile?.role;
  const userId = session?.user.id;

  const { data, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!role || !userId) {
          return { stats: [] as StatItem[], recent: [] as RecentDonation[], savedUnits: 0 };
        }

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
          key: string;
          table: string;
          filters: Record<string, string | boolean>;
          icon: keyof typeof Ionicons.glyphMap;
          tone: ToneKey;
        };

        const definitions: StatDef[] =
          role === 'provider'
            ? [
                {
                  key: 'total_donations',
                  table: 'donations',
                  filters: { provider_id: userId },
                  icon: 'basket',
                  tone: 'primary',
                },
                {
                  key: 'donation_available',
                  table: 'donations',
                  filters: { status: 'available', provider_id: userId },
                  icon: 'sparkles',
                  tone: 'fresh',
                },
                {
                  key: 'donation_claimed',
                  table: 'donations',
                  filters: { status: 'claimed', provider_id: userId },
                  icon: 'time',
                  tone: 'soon',
                },
                {
                  key: 'donation_delivered',
                  table: 'donations',
                  filters: { status: 'delivered', provider_id: userId },
                  icon: 'checkmark-circle',
                  tone: 'primary',
                },
                {
                  key: 'donation_cancelled',
                  table: 'donations',
                  filters: { status: 'cancelled', provider_id: userId },
                  icon: 'close-circle',
                  tone: 'urgent',
                },
              ]
            : role === 'partner'
              ? [
                  {
                    key: 'available_donations',
                    table: 'donations',
                    filters: { status: 'available' },
                    icon: 'basket',
                    tone: 'fresh',
                  },
                  {
                    key: 'total_orders',
                    table: 'orders',
                    filters: { partner_id: userId },
                    icon: 'bag-handle',
                    tone: 'primary',
                  },
                  {
                    key: 'order_pending',
                    table: 'orders',
                    filters: { status: 'pending', partner_id: userId },
                    icon: 'time',
                    tone: 'soon',
                  },
                  {
                    key: 'order_in_transit',
                    table: 'orders',
                    filters: { status: 'in_transit', partner_id: userId },
                    icon: 'navigate',
                    tone: 'primary',
                  },
                  {
                    key: 'order_completed',
                    table: 'orders',
                    filters: { status: 'completed', partner_id: userId },
                    icon: 'checkmark-circle',
                    tone: 'fresh',
                  },
                  {
                    key: 'order_cancelled',
                    table: 'orders',
                    filters: { status: 'cancelled', partner_id: userId },
                    icon: 'close-circle',
                    tone: 'urgent',
                  },
                ]
              : [
                  {
                    key: 'total_users',
                    table: 'profiles',
                    filters: {},
                    icon: 'people',
                    tone: 'primary',
                  },
                  {
                    key: 'total_donations',
                    table: 'donations',
                    filters: {},
                    icon: 'basket',
                    tone: 'fresh',
                  },
                  {
                    key: 'pending_verification',
                    table: 'profiles',
                    filters: { role: 'partner', is_verified: false },
                    icon: 'shield-half',
                    tone: 'soon',
                  },
                  {
                    key: 'total_orders',
                    table: 'orders',
                    filters: {},
                    icon: 'bag-handle',
                    tone: 'primary',
                  },
                  {
                    key: 'providers',
                    table: 'profiles',
                    filters: { role: 'provider' },
                    icon: 'storefront',
                    tone: 'neutral',
                  },
                  {
                    key: 'verified_partners',
                    table: 'profiles',
                    filters: { role: 'partner', is_verified: true },
                    icon: 'shield-checkmark',
                    tone: 'fresh',
                  },
                  ...DONATION_STATUSES.map((status) => ({
                    key: `admin_donation_${status}`,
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
                  ...(['pending', 'in_transit', 'completed', 'cancelled'] as const).map((status) => ({
                    key: `admin_order_${status}`,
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
            key: d.key,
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

        const impactPromise = (async () => {
          if (role === 'partner') {
            const res = await supabase
              .from('orders')
              .select('donations!inner(quantity)')
              .eq('partner_id', userId)
              .eq('status', 'completed')
              .abortSignal(signal);
            if (res.error || !res.data) return 0;
            return (res.data as unknown as { donations: { quantity: number } | null }[]).reduce(
              (sum, row) => sum + (row.donations?.quantity ?? 0),
              0
            );
          }
          let q = supabase.from('donations').select('quantity').eq('status', 'delivered');
          if (role === 'provider') q = q.eq('provider_id', userId);
          const res = await q.abortSignal(signal);
          if (res.error || !res.data) return 0;
          return (res.data as { quantity: number }[]).reduce((sum, row) => sum + (row.quantity ?? 0), 0);
        })();

        const [counts, result, savedUnits] = await Promise.all([
          statsPromise,
          query.abortSignal(signal),
          impactPromise,
        ]);
        if (result.error) throw new Error(result.error.message);
        return { stats: counts, recent: result.data as RecentDonation[], savedUnits };
      },
      [role, userId]
    ),
    { stats: [] as StatItem[], recent: [] as RecentDonation[], savedUnits: 0 }
  );

  if (!profile) return null;

  const greeting = getGreeting(now, lang);
  const heroBg = isDark ? '#17325C' : theme.primary;
  const heroText = '#FFFFFF';
  const heroMuted = 'rgba(255, 255, 255, 0.82)';

  const description =
    profile.role === 'provider'
      ? pick('Kelola donasi makanan dan pantau poin kebaikan Anda.', 'Manage food donations and track your goodness points.')
      : profile.role === 'partner'
        ? pick('Temukan donasi makanan segar dan pantau pesanan Anda.', 'Discover fresh food donations and track your orders.')
        : pick('Pantau aktivitas pengguna, donasi, dan penyaluran SisaBaik.', 'Monitor SisaBaik users, donations, and distribution activity.');

  const roleBadge =
    profile.role === 'provider'
      ? pick('Penyedia Makanan', 'Food Provider')
      : profile.role === 'partner'
        ? pick('Mitra Penyalur', 'Distribution Partner')
        : pick('Admin SisaBaik', 'SisaBaik Admin');

  const featuredCount = profile.role === 'admin' ? 3 : 2;
  const featuredStats = data.stats.slice(0, featuredCount);
  const secondaryStats = data.stats.slice(featuredCount);

  const pendingVerificationCount =
    profile.role === 'admin'
      ? data.stats.find((s) => s.key === 'pending_verification')?.value ?? 0
      : 0;
  const co2Kg = data.savedUnits * 1.1;
  const co2Label = co2Kg >= 100 ? `${Math.round(co2Kg)} kg` : `${co2Kg.toFixed(1)} kg`;

  const quickActions: {
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    subtitle: string;
    tone: ToneKey;
    onPress: () => void;
  }[] =
    profile.role === 'provider'
      ? [
          {
            key: 'donations',
            icon: 'basket',
            label: pick('Donasi saya', 'My donations'),
            subtitle: pick('Kelola stok', 'Manage stock'),
            tone: 'primary',
            onPress: () => router.push('/provider/donations'),
          },
          {
            key: 'rewards',
            icon: 'gift',
            label: pick('Hadiah & Poin', 'Rewards & Points'),
            subtitle: `${profile.points} ${pick('poin', 'pts')}`,
            tone: 'soon',
            onPress: () => router.push('/provider/rewards'),
          },
          {
            key: 'messages',
            icon: 'chatbubble-ellipses',
            label: pick('Pesan', 'Messages'),
            subtitle: pick('Mitra & admin', 'Partners & admin'),
            tone: 'fresh',
            onPress: () => router.push('/provider/messages'),
          },
          {
            key: 'profile',
            icon: 'person',
            label: pick('Profil', 'Profile'),
            subtitle: pick('Akun penyedia', 'Provider account'),
            tone: 'neutral',
            onPress: () => router.push('/provider/profile'),
          },
        ]
      : profile.role === 'partner'
        ? [
            {
              key: 'donations',
              icon: 'basket',
              label: pick('Donasi', 'Donations'),
              subtitle: pick('Stok tersedia', 'Available stock'),
              tone: 'fresh',
              onPress: () => router.push('/partner/donations'),
            },
            {
              key: 'orders',
              icon: 'bag-handle',
              label: pick('Pesanan', 'Orders'),
              subtitle: pick('Pantau ambil', 'Track pickups'),
              tone: 'primary',
              onPress: () => router.push('/partner/orders'),
            },
            {
              key: 'messages',
              icon: 'chatbubble-ellipses',
              label: profile.is_verified ? pick('Pesan', 'Messages') : 'Admin',
              subtitle: profile.is_verified
                ? pick('Chat penyedia', 'Chat providers')
                : pick('Verifikasi', 'Verification'),
              tone: 'soon',
              onPress: () => router.push('/partner/messages'),
            },
            {
              key: 'profile',
              icon: 'person',
              label: pick('Profil', 'Profile'),
              subtitle: pick('Akun mitra', 'Partner account'),
              tone: 'neutral',
              onPress: () => router.push('/partner/profile'),
            },
          ]
        : [
            {
              key: 'users',
              icon: 'people',
              label: pick('Kelola pengguna', 'Manage users'),
              subtitle: pick('Penyedia & mitra', 'Providers & partners'),
              tone: 'primary',
              onPress: () => router.push('/admin/users'),
            },
            {
              key: 'donations',
              icon: 'basket',
              label: pick('Pantau donasi', 'Monitor donations'),
              subtitle: pick('Semua donasi aktif', 'All active donations'),
              tone: 'fresh',
              onPress: () => router.push('/admin/donations'),
            },
            {
              key: 'orders',
              icon: 'bag-handle',
              label: pick('Pantau pesanan', 'Monitor orders'),
              subtitle: pick('Status penyaluran', 'Delivery status'),
              tone: 'primary',
              onPress: () => router.push('/admin/orders'),
            },
            {
              key: 'rewards',
              icon: 'gift',
              label: pick('Kelola hadiah', 'Manage rewards'),
              subtitle: pick('Katalog reward', 'Rewards catalog'),
              tone: 'soon',
              onPress: () => router.push('/admin/rewards'),
            },
            {
              key: 'redemptions',
              icon: 'ticket',
              label: pick('Penukaran hadiah', 'Redemptions'),
              subtitle: pick('Klaim poin penyedia', 'Provider point claims'),
              tone: 'soon',
              onPress: () => router.push('/admin/redemptions'),
            },
            {
              key: 'messages',
              icon: 'chatbubble-ellipses',
              label: pick('Pesan bantuan', 'Support chat'),
              subtitle: pick('Dukungan pengguna', 'User support'),
              tone: 'fresh',
              onPress: () => router.push('/admin/messages'),
            },
          ];

  const heroCta =
    profile.role === 'provider'
      ? {
          icon: 'add-circle' as const,
          label: pick('Buat donasi baru', 'Create new donation'),
          onPress: () =>
            router.push({ pathname: '/provider/donations', params: { create: 'true' } }),
        }
      : profile.role === 'partner'
        ? {
            icon: 'compass' as const,
            label: pick('Jelajahi donasi tersedia', 'Browse available donations'),
            onPress: () => router.push('/partner/donations'),
          }
        : {
            icon: 'shield-checkmark' as const,
            label: pick('Tinjau verifikasi mitra', 'Review partner verifications'),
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
      title={pick('Beranda', 'Home')}
      description={description}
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
                <Text style={styles.rolePillText}>{roleBadge}</Text>
              </View>
            </View>
            <Text style={[styles.organization, { color: heroText }]} numberOfLines={2}>
              {profile.organization_name || profile.full_name || 'SisaBaik'}
            </Text>
          </View>
          <View style={styles.stickerAura}>
            <JellySticker
              style={styles.sticker}
              accessibilityLabel={pick('Stiker Selamatkan Makanan', 'Save Food sticker')}
            />
          </View>
        </View>

        {/* Glass Metric Strip inside Hero */}
        <View style={styles.heroMetricStrip}>
          {profile.role === 'provider' ? (
            <>
              <View style={styles.heroMetricLeft}>
                <View style={styles.heroMetricCoin}>
                  <Coin3D size={34} interactive />
                </View>
                <View>
                  <Text style={styles.heroMetricLabel}>
                    {pick('Poin kebaikan Anda', 'Your goodness points')}
                  </Text>
                  <Text style={styles.heroMetricValue}>
                    {profile.points} {pick('poin', 'points')}
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/provider/rewards')}
                style={({ pressed }) => [styles.heroChipLink, { opacity: pressed ? 0.78 : 1 }]}
              >
                <Text style={styles.heroChipLinkText}>{pick('Hadiah', 'Rewards')}</Text>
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
                <Text style={styles.heroMetricLabel}>
                  {pick('Status akun mitra', 'Partner account status')}
                </Text>
                <Text style={styles.heroMetricValue}>
                  {profile.is_verified
                    ? pick('Terverifikasi · Siap klaim', 'Verified · Ready to claim')
                    : pick('Menunggu verifikasi Admin', 'Pending Admin verification')}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.heroMetricLeft}>
              <View style={styles.heroMetricIcon}>
                <Ionicons name="shield-checkmark" size={16} color="#FFEBB7" />
              </View>
              <View>
                <Text style={styles.heroMetricLabel}>
                  {pick('Antrean verifikasi mitra', 'Partner verification queue')}
                </Text>
                <Text style={styles.heroMetricValue}>
                  {loading
                    ? pick('Memuat…', 'Loading…')
                    : pick(
                        `${pendingVerificationCount} mitra menunggu`,
                        `${pendingVerificationCount} partner${pendingVerificationCount === 1 ? '' : 's'} pending`
                      )}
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

      {/* Environmental Impact Tracker */}
      <View
        style={[
          styles.impactCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.impactHeader}>
          <View style={[styles.impactIconBox, { backgroundColor: theme.freshSoft }]}>
            <Ionicons name="leaf" size={18} color={theme.freshInk} />
          </View>
          <View style={styles.impactTitleCopy}>
            <Text style={[styles.impactTitle, { color: theme.text }]}>
              {profile.role === 'admin'
                ? pick('Dampak lingkungan SisaBaik', 'SisaBaik environmental impact')
                : pick('Dampak lingkungan Anda', 'Your environmental impact')}
            </Text>
            <Text style={[styles.impactSub, { color: theme.textSecondary }]}>
              {pick('Dari donasi yang selesai disalurkan', 'From completed food deliveries')}
            </Text>
          </View>
        </View>
        <View style={styles.impactMetrics}>
          <View style={[styles.impactBox, { backgroundColor: theme.freshSoft }]}>
            <Text style={[styles.impactValue, { color: theme.freshInk }]}>
              {loading && !refreshing ? '—' : data.savedUnits}
            </Text>
            <Text style={[styles.impactLabel, { color: theme.freshInk }]}>
              {pick('Porsi/unit diselamatkan', 'Portions/units rescued')}
            </Text>
          </View>
          <View style={[styles.impactBox, { backgroundColor: theme.secondary }]}>
            <Text style={[styles.impactValue, { color: theme.secondaryForeground }]}>
              {loading && !refreshing ? '—' : co2Label}
            </Text>
            <Text style={[styles.impactLabel, { color: theme.secondaryForeground }]}>
              {pick('Estimasi CO₂ dicegah', 'Estimated CO₂ prevented')}
            </Text>
          </View>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          {pick('Aksi cepat', 'Quick actions')}
        </Text>
      </View>
      <View style={styles.bentoGrid}>
        {quickActions.map((action) => {
          const tone = getToneColors(action.tone);
          return (
            <ScalePressable
              key={action.key}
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
          {pick('Ringkasan aktivitas', 'Activity summary')}
        </Text>
      </View>
      {loading && !refreshing ? (
        <ListSkeleton />
      ) : (
        <>
          <View style={styles.bentoGrid}>
            {featuredStats.map((item) => {
              const tone = getToneColors(item.tone);
              const label = statLabel(item.key, lang);
              return (
                <ScalePressable
                  key={item.key}
                  onPress={() => router.push(item.href)}
                  accessibilityLabel={pick(
                    `${label}: ${item.value}. Lihat daftar`,
                    `${label}: ${item.value}. View list`
                  )}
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
                      {label}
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
                const label = statLabel(item.key, lang);
                return (
                  <ScalePressable
                    key={item.key}
                    onPress={() => router.push(item.href)}
                    accessibilityLabel={pick(
                      `${label}: ${item.value}. Lihat daftar`,
                      `${label}: ${item.value}. View list`
                    )}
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
                        {label}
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
          {pick('Donasi terbaru', 'Recent donations')}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/${profile.role}/donations`)}
          style={({ pressed }) => [styles.seeAllButton, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Text style={[styles.seeAllText, { color: theme.primary }]}>
            {pick('Lihat semua', 'See all')}
          </Text>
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
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            {pick('Belum ada donasi', 'No donations yet')}
          </Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            {profile.role === 'provider'
              ? pick(
                  'Mulai bagikan makanan layak konsumsi agar sampai ke penerima yang membutuhkan.',
                  'Start sharing surplus food so it reaches people who need it.'
                )
              : profile.role === 'partner'
                ? pick(
                    'Saat ini belum ada donasi tersedia. Tarik ke bawah untuk menyegarkan daftar.',
                    'No donations are available right now. Pull down to refresh.'
                  )
                : pick(
                    'Belum ada aktivitas donasi yang tercatat di platform.',
                    'No donation activity has been recorded on the platform yet.'
                  )}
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
                  {pick('Buat donasi pertama', 'Create first donation')}
                </Text>
              </View>
            </ScalePressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.recentList}>
        {data.recent.map((d) => {
          const badge = getStatusBadgeStyle(d.status);
          const displayStatus = statusLabel(d.status, lang);
          const displayUnit = unitLabel(d.unit, lang);
          return (
            <ScalePressable
              key={d.id}
              onPress={() =>
                profile.role === 'admin'
                  ? router.push('/admin/donations')
                  : router.push({ pathname: `/${profile.role}/donation/[id]`, params: { id: d.id } })
              }
              accessibilityLabel={`${d.food_name}, ${d.quantity} ${displayUnit}, ${displayStatus}`}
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
                          {displayStatus}
                        </Text>
                      </View>
                      <View style={[styles.portionChip, { backgroundColor: theme.muted }]}>
                        <Ionicons name="cube-outline" size={13} color={theme.textSecondary} />
                        <Text style={[styles.portionText, { color: theme.textSecondary }]}>
                          {d.quantity} {displayUnit}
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
  heroMetricCoin: {
    width: 36,
    height: 36,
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

  /* Environmental Impact Tracker */
  impactCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 15,
    gap: 12,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  impactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  impactIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  impactTitleCopy: {
    flex: 1,
    gap: 1,
  },
  impactTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15,
    letterSpacing: -0.2,
  },
  impactSub: {
    fontFamily,
    fontSize: 12,
  },
  impactMetrics: {
    flexDirection: 'row',
    gap: 10,
  },
  impactBox: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 2,
  },
  impactValue: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.5,
  },
  impactLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 11.5,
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
