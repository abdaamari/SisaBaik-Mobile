import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { fontFamily, jakartaFont, Theme } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useLoad } from "@/hooks/use-load";
import { useNow } from "@/hooks/use-now";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth";
import { type Donation, type DonationStatus } from "@/lib/donations";
import { hapticSelection } from "@/lib/haptics";
import { statusLabel, unitLabel, useLanguage, type Language } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { BrandMark } from "./brand";
import { Coin3D } from "./coin-3d";
import {
  buildSevenDayTrend,
  EcoTrendChart,
  type DailyTrendPoint,
} from "./eco-trend-chart";
import { Freshness } from "./freshness";
import { HeroCard, HeroGlassStrip } from "./hero-card";
import { HorizontalScrollIndicator } from "./horizontal-scroll-bar";
import { ImpactShareSheet } from "./impact-share-sheet";
import { JellySticker } from "./jelly-sticker";
import { RollingCounter } from "./rolling-counter";
import { Screen } from "./screen";
import { StatsGridSkeleton } from "./skeletons";
import { VerifiedBadge } from "./verified-badge";

type RecentDonation = Pick<
  Donation,
  | "id"
  | "food_name"
  | "quantity"
  | "unit"
  | "status"
  | "expiry_time"
  | "image_url"
>;

type StatItem = {
  key: string;
  value: number;
  href: Href;
  icon: keyof typeof Ionicons.glyphMap;
  tone: ToneKey;
};

type ToneKey = "primary" | "fresh" | "soon" | "urgent" | "neutral";

const DONATION_STATUSES: DonationStatus[] = [
  "available",
  "claimed",
  "delivered",
  "cancelled",
];

function statLabel(key: string, lang: Language): string {
  switch (key) {
    case "total_donations":
      return lang === "en" ? "Total donations" : "Total donasi";
    case "donation_available":
      return statusLabel("available", lang);
    case "donation_claimed":
      return statusLabel("claimed", lang);
    case "donation_delivered":
      return statusLabel("delivered", lang);
    case "donation_cancelled":
      return statusLabel("cancelled", lang);
    case "available_donations":
      return lang === "en" ? "Available donations" : "Donasi tersedia";
    case "total_orders":
      return lang === "en" ? "Total orders" : "Total pesanan";
    case "order_pending":
      return lang === "en" ? "Pending" : "Menunggu";
    case "order_in_transit":
      return lang === "en" ? "Picking up" : "Sedang dijemput";
    case "order_completed":
      return lang === "en" ? "Completed" : "Selesai";
    case "order_cancelled":
      return lang === "en" ? "Cancelled" : "Dibatalkan";
    case "total_users":
      return lang === "en" ? "Total users" : "Total pengguna";
    case "pending_verification":
      return lang === "en" ? "Pending verification" : "Menunggu verifikasi";
    case "providers":
      return lang === "en" ? "Providers" : "Penyedia";
    case "verified_partners":
      return lang === "en" ? "Verified partners" : "Mitra terverifikasi";
    case "admin_donation_available":
      return `${lang === "en" ? "Donations" : "Donasi"} · ${statusLabel("available", lang)}`;
    case "admin_donation_claimed":
      return `${lang === "en" ? "Donations" : "Donasi"} · ${statusLabel("claimed", lang)}`;
    case "admin_donation_delivered":
      return `${lang === "en" ? "Donations" : "Donasi"} · ${statusLabel("delivered", lang)}`;
    case "admin_donation_cancelled":
      return `${lang === "en" ? "Donations" : "Donasi"} · ${statusLabel("cancelled", lang)}`;
    case "admin_order_pending":
      return lang === "en" ? "Orders · Pending" : "Pesanan · Menunggu";
    case "admin_order_in_transit":
      return lang === "en" ? "Orders · Picking up" : "Pesanan · Dijemput";
    case "admin_order_completed":
      return lang === "en" ? "Orders · Completed" : "Pesanan · Selesai";
    case "admin_order_cancelled":
      return lang === "en" ? "Orders · Cancelled" : "Pesanan · Dibatalkan";
    default:
      return key;
  }
}

function getGreeting(nowMs: number, lang: Language) {
  const hour = new Date(nowMs).getHours();
  if (lang === "en") {
    if (hour >= 4 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 18) return "Good afternoon";
    return "Good evening";
  }
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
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
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={style}
    >
      <Animated.View style={animatedStyle}>{children}</Animated.View>
    </Pressable>
  );
}

const CAROUSEL_CARD_WIDTH = 228;
const CAROUSEL_GAP = 12;
const CAROUSEL_STEP = CAROUSEL_CARD_WIDTH + CAROUSEL_GAP;
const IMPACT_MILESTONES = [10, 25, 50, 100, 250, 500, 1000];

function nextImpactTarget(savedUnits: number) {
  for (const target of IMPACT_MILESTONES) {
    if (savedUnits < target) return target;
  }
  return Math.ceil((savedUnits + 1) / 500) * 500;
}

function DonationCarouselCard({
  donation,
  index,
  scrollX,
  badge,
  displayStatus,
  displayUnit,
  onPress,
}: {
  donation: RecentDonation;
  index: number;
  scrollX: SharedValue<number>;
  badge: { bg: string; ink: string; dot: string };
  displayStatus: string;
  displayUnit: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  const cardMotionStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const input = [
      (index - 1) * CAROUSEL_STEP,
      index * CAROUSEL_STEP,
      (index + 1) * CAROUSEL_STEP,
    ];
    return {
      transform: [
        {
          scale: interpolate(
            scrollX.get(),
            input,
            [0.935, 1, 0.935],
            Extrapolation.CLAMP,
          ),
        },
        {
          translateY: interpolate(
            scrollX.get(),
            input,
            [4, 0, 4],
            Extrapolation.CLAMP,
          ),
        },
      ],
      opacity: interpolate(
        scrollX.get(),
        input,
        [0.85, 1, 0.85],
        Extrapolation.CLAMP,
      ),
    };
  });

  const photoParallaxStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const input = [
      (index - 1) * CAROUSEL_STEP,
      index * CAROUSEL_STEP,
      (index + 1) * CAROUSEL_STEP,
    ];
    return {
      transform: [
        {
          translateX: interpolate(
            scrollX.get(),
            input,
            [-14, 0, 14],
            Extrapolation.CLAMP,
          ),
        },
        { scale: 1.13 },
      ],
    };
  });

  return (
    <Animated.View style={[styles.carouselItemWrap, cardMotionStyle]}>
      <ScalePressable
        scaleTo={0.96}
        onPress={onPress}
        accessibilityLabel={`${donation.food_name}, ${donation.quantity} ${displayUnit}, ${displayStatus}`}
      >
        <View
          style={[
            styles.carouselCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.carouselMedia}>
            {donation.image_url ? (
              <Animated.View
                style={[styles.carouselPhotoParallaxWrap, photoParallaxStyle]}
              >
                <Image
                  source={donation.image_url}
                  cachePolicy="memory-disk"
                  contentFit="cover"
                  style={styles.carouselPhoto}
                />
              </Animated.View>
            ) : (
              <View
                style={[
                  styles.carouselPhotoPlaceholder,
                  { backgroundColor: theme.secondary },
                ]}
              >
                <Ionicons
                  name="restaurant-outline"
                  size={30}
                  color={theme.primary}
                />
              </View>
            )}

            <View
              style={[styles.floatingStatusPill, { backgroundColor: badge.bg }]}
            >
              <View
                style={[styles.statusPillDot, { backgroundColor: badge.dot }]}
              />
              <Text style={[styles.statusPillText, { color: badge.ink }]}>
                {displayStatus}
              </Text>
            </View>

            <View style={styles.floatingPortionPill}>
              <Ionicons name="cube-outline" size={11.5} color="#FFFFFF" />
              <Text style={styles.floatingPortionText}>
                {donation.quantity} {displayUnit}
              </Text>
            </View>
          </View>

          <View style={styles.carouselBody}>
            <View style={styles.donationTopRow}>
              <Text
                style={[styles.carouselName, { color: theme.text }]}
                numberOfLines={1}
              >
                {donation.food_name}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.textSecondary}
              />
            </View>

            {donation.status === "available" ? (
              <Freshness expiry={donation.expiry_time} />
            ) : (
              <Text
                style={[
                  styles.carouselSubStatus,
                  { color: theme.textSecondary },
                ]}
                numberOfLines={1}
              >
                {displayStatus} · {donation.quantity} {displayUnit}
              </Text>
            )}
          </View>
        </View>
      </ScalePressable>
    </Animated.View>
  );
}

export function Dashboard() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const router = useRouter();
  const now = useNow(60_000);
  const { profile, session } = useAuth();
  const { lang, locale, pick } = useLanguage();
  const role = profile?.role;
  const userId = session?.user.id;
  const carouselScrollX = useSharedValue(0);
  const lastCarouselIndex = useSharedValue(0);
  const [carouselContainerW, setCarouselContainerW] = useState(0);
  const [carouselContentW, setCarouselContentW] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const onCarouselScroll = useAnimatedScrollHandler((event) => {
    const x = event.contentOffset.x;
    carouselScrollX.set(x);
    const nextIdx = Math.max(0, Math.round(x / CAROUSEL_STEP));
    if (nextIdx !== lastCarouselIndex.get()) {
      lastCarouselIndex.set(nextIdx);
      scheduleOnRN(hapticSelection);
    }
  });

  const { data, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!role || !userId) {
          return {
            stats: [] as StatItem[],
            recent: [] as RecentDonation[],
            savedUnits: 0,
            dailyTrend: [] as DailyTrendPoint[],
          };
        }

        const count = async (
          table: string,
          filters: Record<string, string | boolean>,
        ) => {
          let query = supabase
            .from(table)
            .select("id", { count: "exact", head: true });
          for (const [key, value] of Object.entries(filters))
            query = query.eq(key, value);
          if (role === "partner" && table === "donations") {
            query = query.gt("expiry_time", new Date().toISOString());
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
          role === "provider"
            ? [
                {
                  key: "total_donations",
                  table: "donations",
                  filters: { provider_id: userId },
                  icon: "basket",
                  tone: "primary",
                },
                {
                  key: "donation_available",
                  table: "donations",
                  filters: { status: "available", provider_id: userId },
                  icon: "sparkles",
                  tone: "fresh",
                },
                {
                  key: "donation_claimed",
                  table: "donations",
                  filters: { status: "claimed", provider_id: userId },
                  icon: "time",
                  tone: "soon",
                },
                {
                  key: "donation_delivered",
                  table: "donations",
                  filters: { status: "delivered", provider_id: userId },
                  icon: "checkmark-circle",
                  tone: "primary",
                },
                {
                  key: "donation_cancelled",
                  table: "donations",
                  filters: { status: "cancelled", provider_id: userId },
                  icon: "close-circle",
                  tone: "urgent",
                },
              ]
            : role === "partner"
              ? [
                  {
                    key: "available_donations",
                    table: "donations",
                    filters: { status: "available" },
                    icon: "basket",
                    tone: "fresh",
                  },
                  {
                    key: "total_orders",
                    table: "orders",
                    filters: { partner_id: userId },
                    icon: "bag-handle",
                    tone: "primary",
                  },
                  {
                    key: "order_pending",
                    table: "orders",
                    filters: { status: "pending", partner_id: userId },
                    icon: "time",
                    tone: "soon",
                  },
                  {
                    key: "order_in_transit",
                    table: "orders",
                    filters: { status: "in_transit", partner_id: userId },
                    icon: "navigate",
                    tone: "primary",
                  },
                  {
                    key: "order_completed",
                    table: "orders",
                    filters: { status: "completed", partner_id: userId },
                    icon: "checkmark-circle",
                    tone: "fresh",
                  },
                  {
                    key: "order_cancelled",
                    table: "orders",
                    filters: { status: "cancelled", partner_id: userId },
                    icon: "close-circle",
                    tone: "urgent",
                  },
                ]
              : [
                  {
                    key: "total_users",
                    table: "profiles",
                    filters: {},
                    icon: "people",
                    tone: "primary",
                  },
                  {
                    key: "total_donations",
                    table: "donations",
                    filters: {},
                    icon: "basket",
                    tone: "fresh",
                  },
                  {
                    key: "pending_verification",
                    table: "profiles",
                    filters: { role: "partner", is_verified: false },
                    icon: "shield-half",
                    tone: "soon",
                  },
                  {
                    key: "total_orders",
                    table: "orders",
                    filters: {},
                    icon: "bag-handle",
                    tone: "primary",
                  },
                  {
                    key: "providers",
                    table: "profiles",
                    filters: { role: "provider" },
                    icon: "storefront",
                    tone: "neutral",
                  },
                  {
                    key: "verified_partners",
                    table: "profiles",
                    filters: { role: "partner", is_verified: true },
                    icon: "shield-checkmark",
                    tone: "fresh",
                  },
                  ...DONATION_STATUSES.map((status) => ({
                    key: `admin_donation_${status}`,
                    table: "donations",
                    filters: { status },
                    icon: "basket-outline" as const,
                    tone: (status === "available"
                      ? "fresh"
                      : status === "claimed"
                        ? "soon"
                        : status === "cancelled"
                          ? "urgent"
                          : "primary") as ToneKey,
                  })),
                  ...(
                    ["pending", "in_transit", "completed", "cancelled"] as const
                  ).map((status) => ({
                    key: `admin_order_${status}`,
                    table: "orders",
                    filters: { status },
                    icon: "bag-handle-outline" as const,
                    tone: (status === "completed"
                      ? "fresh"
                      : status === "pending"
                        ? "soon"
                        : status === "cancelled"
                          ? "urgent"
                          : "primary") as ToneKey,
                  })),
                ];

        const statsPromise = Promise.all(
          definitions.map(async (d) => ({
            key: d.key,
            value: await count(d.table, d.filters),
            icon: d.icon,
            tone: d.tone,
            href: (d.table === "profiles"
              ? {
                  pathname: "/admin/users",
                  params: {
                    role: String(d.filters.role ?? "all"),
                    verified: String(d.filters.is_verified ?? ""),
                  },
                }
              : {
                  pathname:
                    d.table === "orders"
                      ? `/${role}/orders`
                      : `/${role}/donations`,
                  params: { status: String(d.filters.status ?? "all") },
                }) as Href,
          })),
        );

        let query = supabase
          .from("donations")
          .select(
            "id, food_name, quantity, unit, status, expiry_time, image_url",
          )
          .order("created_at", { ascending: false })
          .limit(5);
        if (role === "provider") query = query.eq("provider_id", userId);
        if (role === "partner") {
          query = query
            .eq("status", "available")
            .gt("expiry_time", new Date().toISOString());
        }

        const impactPromise = (async () => {
          if (role === "partner") {
            const res = await supabase
              .from("orders")
              .select("completed_at, donations!inner(quantity)")
              .eq("partner_id", userId)
              .eq("status", "completed")
              .abortSignal(signal);
            if (res.error || !res.data) {
              return { savedUnits: 0, dailyTrend: buildSevenDayTrend([], locale) };
            }
            const rows = res.data as unknown as {
              completed_at: string | null;
              donations: { quantity: number } | null;
            }[];
            const savedUnits = rows.reduce(
              (sum, row) => sum + (row.donations?.quantity ?? 0),
              0,
            );
            const dailyTrend = buildSevenDayTrend(
              rows.map((row) => ({
                timestamp: row.completed_at,
                portions: row.donations?.quantity ?? 0,
              })),
              locale,
            );
            return { savedUnits, dailyTrend };
          }
          let q = supabase
            .from("donations")
            .select("quantity, updated_at")
            .eq("status", "delivered");
          if (role === "provider") q = q.eq("provider_id", userId);
          const res = await q.abortSignal(signal);
          if (res.error || !res.data) {
            return { savedUnits: 0, dailyTrend: buildSevenDayTrend([], locale) };
          }
          const rows = res.data as { quantity: number; updated_at: string | null }[];
          const savedUnits = rows.reduce((sum, row) => sum + (row.quantity ?? 0), 0);
          const dailyTrend = buildSevenDayTrend(
            rows.map((row) => ({
              timestamp: row.updated_at,
              portions: row.quantity ?? 0,
            })),
            locale,
          );
          return { savedUnits, dailyTrend };
        })();

        const [counts, result, impact] = await Promise.all([
          statsPromise,
          query.abortSignal(signal),
          impactPromise,
        ]);
        if (result.error) throw new Error(result.error.message);
        return {
          stats: counts,
          recent: result.data as RecentDonation[],
          savedUnits: impact.savedUnits,
          dailyTrend: impact.dailyTrend,
        };
      },
      [role, userId, locale],
    ),
    {
      stats: [] as StatItem[],
      recent: [] as RecentDonation[],
      savedUnits: 0,
      dailyTrend: [] as DailyTrendPoint[],
    },
  );

  if (!profile) return null;

  const greeting = getGreeting(now, lang);
  const heroText = "#FFFFFF";
  const heroMuted = "rgba(255, 255, 255, 0.82)";

  const roleBadge =
    profile.role === "provider"
      ? pick("Penyedia Makanan", "Food Provider")
      : profile.role === "partner"
        ? pick("Mitra Penyalur", "Distribution Partner")
        : pick("Admin SisaBaik", "SisaBaik Admin");

  const pendingVerificationCount =
    profile.role === "admin"
      ? (data.stats.find((s) => s.key === "pending_verification")?.value ?? 0)
      : 0;
  const completedCount =
    profile.role === "provider"
      ? (data.stats.find((s) => s.key === "donation_delivered")?.value ?? undefined)
      : profile.role === "partner"
        ? (data.stats.find((s) => s.key === "order_completed")?.value ?? undefined)
        : undefined;
  const co2Kg = data.savedUnits * 1.1;
  const co2Label =
    co2Kg >= 100 ? `${Math.round(co2Kg)} kg` : `${co2Kg.toFixed(1)} kg`;
  const impactTarget = nextImpactTarget(data.savedUnits);
  const impactRatio =
    data.savedUnits > 0 ? Math.min(1, data.savedUnits / impactTarget) : 0;
  const impactPercent = Math.round(impactRatio * 100);
  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference *
    (1 - (impactRatio > 0 ? Math.max(0.06, impactRatio) : 0));

  const quickActions: {
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    tone: ToneKey;
    onPress: () => void;
  }[] =
    profile.role === "provider"
      ? [
          {
            key: "donations",
            icon: "basket",
            label: pick("Donasi", "Donations"),
            tone: "primary",
            onPress: () => router.push("/provider/donations"),
          },
          {
            key: "rewards",
            icon: "gift",
            label: pick("Hadiah", "Rewards"),
            tone: "soon",
            onPress: () => router.push("/provider/rewards"),
          },
          {
            key: "messages",
            icon: "chatbubble-ellipses",
            label: pick("Pesan", "Messages"),
            tone: "fresh",
            onPress: () => router.push("/provider/messages"),
          },
          {
            key: "profile",
            icon: "person",
            label: pick("Profil", "Profile"),
            tone: "neutral",
            onPress: () => router.push("/provider/profile"),
          },
        ]
      : profile.role === "partner"
        ? [
            {
              key: "donations",
              icon: "basket",
              label: pick("Donasi", "Donations"),
              tone: "fresh",
              onPress: () => router.push("/partner/donations"),
            },
            {
              key: "orders",
              icon: "bag-handle",
              label: pick("Pesanan", "Orders"),
              tone: "primary",
              onPress: () => router.push("/partner/orders"),
            },
            {
              key: "messages",
              icon: "chatbubble-ellipses",
              label: profile.is_verified ? pick("Pesan", "Messages") : "Admin",
              tone: "soon",
              onPress: () => router.push("/partner/messages"),
            },
            {
              key: "profile",
              icon: "person",
              label: pick("Profil", "Profile"),
              tone: "neutral",
              onPress: () => router.push("/partner/profile"),
            },
          ]
        : [
            {
              key: "users",
              icon: "people",
              label: pick("Pengguna", "Users"),
              tone: "primary",
              onPress: () => router.push("/admin/users"),
            },
            {
              key: "donations",
              icon: "basket",
              label: pick("Donasi", "Donations"),
              tone: "fresh",
              onPress: () => router.push("/admin/donations"),
            },
            {
              key: "orders",
              icon: "bag-handle",
              label: pick("Pesanan", "Orders"),
              tone: "primary",
              onPress: () => router.push("/admin/orders"),
            },
            {
              key: "rewards",
              icon: "gift",
              label: pick("Hadiah", "Rewards"),
              tone: "soon",
              onPress: () => router.push("/admin/rewards"),
            },
            {
              key: "redemptions",
              icon: "ticket",
              label: pick("Tukar", "Redeem"),
              tone: "soon",
              onPress: () => router.push("/admin/redemptions"),
            },
            {
              key: "messages",
              icon: "chatbubble-ellipses",
              label: pick("Pesan", "Support"),
              tone: "fresh",
              onPress: () => router.push("/admin/messages"),
            },
          ];

  const heroCta =
    profile.role === "provider"
      ? {
          icon: "add-circle" as const,
          label: pick("Buat donasi baru", "Create new donation"),
          onPress: () =>
            router.push({
              pathname: "/provider/donations",
              params: { create: "true" },
            }),
        }
      : profile.role === "partner"
        ? {
            icon: "compass" as const,
            label: pick(
              "Jelajahi donasi tersedia",
              "Browse available donations",
            ),
            onPress: () => router.push("/partner/donations"),
          }
        : {
            icon: "shield-checkmark" as const,
            label: pick(
              "Tinjau verifikasi mitra",
              "Review partner verifications",
            ),
            onPress: () => router.push("/admin/verification"),
          };

  const getToneColors = (tone: ToneKey) => {
    switch (tone) {
      case "fresh":
        return {
          bg: theme.freshSoft,
          ink: theme.freshInk,
          accent: theme.fresh,
        };
      case "soon":
        return { bg: theme.soonSoft, ink: theme.soonInk, accent: theme.soon };
      case "urgent":
        return {
          bg: theme.urgentSoft,
          ink: theme.urgentInk,
          accent: theme.urgent,
        };
      case "neutral":
        return {
          bg: theme.muted,
          ink: theme.textSecondary,
          accent: theme.textSecondary,
        };
      case "primary":
      default:
        return {
          bg: theme.secondary,
          ink: theme.secondaryForeground,
          accent: theme.primary,
        };
    }
  };

  const getStatusBadgeStyle = (status: DonationStatus) => {
    switch (status) {
      case "available":
        return { bg: theme.freshSoft, ink: theme.freshInk, dot: theme.fresh };
      case "claimed":
        return { bg: theme.soonSoft, ink: theme.soonInk, dot: theme.soon };
      case "delivered":
        return {
          bg: theme.secondary,
          ink: theme.secondaryForeground,
          dot: theme.primary,
        };
      case "cancelled":
        return {
          bg: theme.urgentSoft,
          ink: theme.urgentInk,
          dot: theme.urgent,
        };
    }
  };

  return (
    <Screen
      title={pick("Beranda", "Home")}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={theme.primary}
          colors={[theme.primary]}
          progressBackgroundColor={theme.card}
        />
      }
    >
      {error ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: theme.urgentSoft, borderColor: theme.urgent },
          ]}
        >
          <Ionicons name="alert-circle" size={18} color={theme.urgentInk} />
          <Text
            accessibilityRole="alert"
            style={[styles.errorText, { color: theme.urgentInk }]}
          >
            {error}
          </Text>
        </View>
      ) : null}

      {/* Hero Impact Card */}
      <HeroCard>
        <View style={styles.heroTop}>
          <View style={styles.heroIdentity}>
            <View style={styles.heroMetaRow}>
              <Text style={[styles.greeting, { color: heroMuted }]}>
                {greeting}
              </Text>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{roleBadge}</Text>
              </View>
            </View>
            <Text
              style={[styles.organization, { color: heroText }]}
              numberOfLines={1}
            >
              {profile.organization_name || profile.full_name || "SisaBaik"}
            </Text>
          </View>
          <View style={styles.stickerWrap}>
            <JellySticker
              style={styles.sticker}
              accessibilityLabel={pick(
                "Stiker Selamatkan Makanan",
                "Save Food sticker",
              )}
            />
          </View>
        </View>

        {/* Deep Glass Metric Strip inside Hero */}
        <HeroGlassStrip>
          {profile.role === "provider" ? (
            <>
              <View style={styles.heroMetricLeft}>
                <View style={styles.heroMetricCoin}>
                  <Coin3D size={30} interactive />
                </View>
                <View style={styles.heroMetricCopy}>
                  <Text style={styles.heroMetricLabel} numberOfLines={1}>
                    {pick("Poin kebaikan Anda", "Your goodness points")}
                  </Text>
                  <RollingCounter
                    value={profile.points}
                    locale={locale}
                    suffix={pick(" poin", " points")}
                    style={styles.heroMetricValue}
                  />
                </View>
              </View>
              <ScalePressable
                onPress={() => router.push("/provider/rewards")}
                scaleTo={0.93}
              >
                <View style={styles.heroChipLink}>
                  <Text style={styles.heroChipLinkText}>
                    {pick("Hadiah", "Rewards")}
                  </Text>
                  <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
                </View>
              </ScalePressable>
            </>
          ) : profile.role === "partner" ? (
            <>
              <View style={styles.heroMetricLeft}>
                <View style={styles.heroMetricCoin}>
                  <VerifiedBadge
                    verified={profile.is_verified}
                    size={34}
                    interactive
                  />
                </View>
                <View style={styles.heroMetricCopy}>
                  <Text style={styles.heroMetricLabel} numberOfLines={1}>
                    {pick("Status akun mitra", "Partner account status")}
                  </Text>
                  <Text style={styles.heroMetricValue} numberOfLines={1}>
                    {profile.is_verified
                      ? pick("Terverifikasi", "Verified")
                      : pick("Menunggu verifikasi", "Pending verification")}
                  </Text>
                </View>
              </View>
              <ScalePressable
                onPress={() =>
                  router.push(
                    profile.is_verified
                      ? "/partner/orders"
                      : "/partner/messages",
                  )
                }
                scaleTo={0.93}
              >
                <View
                  style={[
                    styles.heroChipLink,
                    profile.is_verified
                      ? styles.heroChipVerified
                      : styles.heroChipPending,
                  ]}
                >
                  <Text style={styles.heroChipLinkText}>
                    {profile.is_verified
                      ? pick("Pesanan", "Orders")
                      : pick("Hubungi", "Contact")}
                  </Text>
                  <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
                </View>
              </ScalePressable>
            </>
          ) : (
            <View style={styles.heroMetricLeft}>
              <View style={styles.heroMetricIcon}>
                <Ionicons name="shield-checkmark" size={15} color="#FFEBB7" />
              </View>
              <View style={styles.heroMetricCopy}>
                <Text style={styles.heroMetricLabel} numberOfLines={1}>
                  {pick(
                    "Antrean verifikasi mitra",
                    "Partner verification queue",
                  )}
                </Text>
                <Text style={styles.heroMetricValue} numberOfLines={1}>
                  {loading
                    ? pick("Memuat…", "Loading…")
                    : pick(
                        `${pendingVerificationCount} mitra menunggu`,
                        `${pendingVerificationCount} partner${pendingVerificationCount === 1 ? "" : "s"} pending`,
                      )}
                </Text>
              </View>
            </View>
          )}
        </HeroGlassStrip>

        {/* Hero Primary CTA */}
        <ScalePressable onPress={heroCta.onPress} scaleTo={0.97}>
          <View
            style={[
              styles.heroCtaButton,
              isDark && { backgroundColor: theme.primary },
            ]}
          >
            <View
              style={[
                styles.heroCtaIconBadge,
                {
                  backgroundColor: isDark
                    ? "rgba(255, 255, 255, 0.18)"
                    : "rgba(20, 73, 184, 0.1)",
                },
              ]}
            >
              <Ionicons
                name={heroCta.icon}
                size={16}
                color={isDark ? theme.primaryForeground : "#1449B8"}
              />
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.heroCtaText,
                isDark && { color: theme.primaryForeground },
              ]}
            >
              {heroCta.label}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={16}
              color={isDark ? theme.primaryForeground : "#1449B8"}
              style={styles.heroCtaArrow}
            />
          </View>
        </ScalePressable>
      </HeroCard>

      {/* Unverified Partner Onboarding Checklist */}
      {profile.role === "partner" && !profile.is_verified ? (
        <PartnerVerificationCard
          organizationName={profile.organization_name}
          phone={profile.phone}
          address={profile.address}
          onEditProfile={() => router.push("/edit-profile")}
          onContactAdmin={() => router.push("/partner/messages")}
        />
      ) : null}

      {/* Quick Actions Icon Dock */}
      <View
        style={[
          styles.quickDock,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        {quickActions.map((action) => {
          const tone = getToneColors(action.tone);
          return (
            <ScalePressable
              key={action.key}
              onPress={action.onPress}
              scaleTo={0.9}
              accessibilityLabel={action.label}
              style={
                quickActions.length > 4
                  ? styles.quickTileWrapThree
                  : styles.quickTileWrapFour
              }
            >
              <View style={styles.quickTile}>
                <View
                  style={[styles.quickIconBox, { backgroundColor: tone.bg }]}
                >
                  {action.icon === "basket" || action.icon === "basket-outline" ? (
                    <BrandMark size={24} color={tone.ink} heartColor={tone.bg} />
                  ) : (
                    <Ionicons name={action.icon} size={23} color={tone.ink} />
                  )}
                </View>
                <Text
                  style={[styles.quickLabel, { color: theme.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {action.label}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </View>

      {/* Recent Donations — Horizontal Photo Carousel */}
      <View style={styles.sectionHeader}>
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: theme.text }]}
        >
          {pick("Donasi terbaru", "Recent donations")}
        </Text>
        <ScalePressable
          onPress={() => router.push(`/${profile.role}/donations`)}
          scaleTo={0.93}
        >
          <View style={styles.seeAllButton}>
            <Text style={[styles.seeAllText, { color: theme.primary }]}>
              {pick("Lihat semua", "See all")}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={theme.primary} />
          </View>
        </ScalePressable>
      </View>

      {!loading && !data.recent.length ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View
            style={[styles.emptyIconBox, { backgroundColor: theme.secondary }]}
          >
            <BrandMark size={30} color={theme.primary} heartColor={theme.secondary} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            {pick("Belum ada donasi", "No donations yet")}
          </Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            {profile.role === "provider"
              ? pick(
                  "Mulai bagikan makanan layak konsumsi agar sampai ke penerima yang membutuhkan.",
                  "Start sharing surplus food so it reaches people who need it.",
                )
              : profile.role === "partner"
                ? pick(
                    "Saat ini belum ada donasi tersedia. Tarik ke bawah untuk menyegarkan daftar.",
                    "No donations are available right now. Pull down to refresh.",
                  )
                : pick(
                    "Belum ada aktivitas donasi yang tercatat di platform.",
                    "No donation activity has been recorded on the platform yet.",
                  )}
          </Text>
          {profile.role === "provider" ? (
            <ScalePressable
              onPress={() =>
                router.push({
                  pathname: "/provider/donations",
                  params: { create: "true" },
                })
              }
            >
              <View
                style={[styles.emptyCta, { backgroundColor: theme.primary }]}
              >
                <Ionicons
                  name="add"
                  size={18}
                  color={theme.primaryForeground}
                />
                <Text
                  style={[
                    styles.emptyCtaText,
                    { color: theme.primaryForeground },
                  ]}
                >
                  {pick("Buat donasi pertama", "Create first donation")}
                </Text>
              </View>
            </ScalePressable>
          ) : null}
        </View>
      ) : data.recent.length > 0 ? (
        <View style={styles.carouselWrap}>
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={CAROUSEL_STEP}
            snapToAlignment="start"
            disableIntervalMomentum
            onScroll={onCarouselScroll}
            scrollEventThrottle={16}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (Math.abs(w - carouselContainerW) > 1)
                setCarouselContainerW(w);
            }}
            onContentSizeChange={(w) => {
              if (Math.abs(w - carouselContentW) > 1) setCarouselContentW(w);
            }}
            style={styles.carouselBleed}
            contentContainerStyle={styles.carouselContent}
          >
            {data.recent.map((d, index) => (
              <DonationCarouselCard
                key={d.id}
                donation={d}
                index={index}
                scrollX={carouselScrollX}
                badge={getStatusBadgeStyle(d.status)}
                displayStatus={statusLabel(d.status, lang)}
                displayUnit={unitLabel(d.unit, lang)}
                onPress={() =>
                  profile.role === "admin"
                    ? router.push("/admin/donations")
                    : router.push({
                        pathname: `/${profile.role}/donation/[id]`,
                        params: { id: d.id },
                      })
                }
              />
            ))}
          </Animated.ScrollView>
          <HorizontalScrollIndicator
            scrollX={carouselScrollX}
            contentWidth={carouselContentW}
            containerWidth={carouselContainerW}
            trackWidth={72}
          />
        </View>
      ) : null}

      {/* Environmental Impact Tracker + Leaderboard Entry */}
      <ScalePressable
        onPress={() => router.push("/leaderboard")}
        scaleTo={0.975}
        accessibilityLabel={pick(
          "Dampak lingkungan. Ketuk untuk membuka papan peringkat pahlawan pangan",
          "Eco impact. Tap to open the food hero leaderboard",
        )}
      >
        <View
          style={[
            styles.impactCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.impactMainRow}>
            <View style={styles.impactRingWrap}>
              <Svg width={86} height={86} viewBox="0 0 86 86">
                <Defs>
                  <LinearGradient id="ecoRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor="#22C55E" />
                    <Stop offset="100%" stopColor={theme.primary} />
                  </LinearGradient>
                </Defs>
                <Circle
                  cx={43}
                  cy={43}
                  r={ringRadius}
                  stroke={theme.muted}
                  strokeWidth={8}
                  fill="none"
                />
                <Circle
                  cx={43}
                  cy={43}
                  r={ringRadius}
                  stroke="url(#ecoRingGrad)"
                  strokeWidth={8}
                  strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={
                    loading && !refreshing ? ringCircumference : ringOffset
                  }
                  strokeLinecap="round"
                  fill="none"
                  transform="rotate(-90 43 43)"
                />
              </Svg>
              <View pointerEvents="none" style={styles.impactRingCenter}>
                <Ionicons name="leaf" size={13} color={theme.fresh} />
                <Text style={[styles.impactRingPct, { color: theme.text }]}>
                  {loading && !refreshing ? "—" : `${impactPercent}%`}
                </Text>
              </View>
            </View>

            <View style={styles.impactRight}>
              <View style={styles.impactTopLine}>
                <Text
                  style={[styles.impactTitle, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {pick("Dampak lingkungan", "Eco impact")}
                </Text>
                <View style={styles.impactTopActions}>
                  <View
                    style={[
                      styles.impactTargetPill,
                      { backgroundColor: theme.freshSoft },
                    ]}
                  >
                    <Text
                      style={[styles.impactTargetText, { color: theme.freshInk }]}
                    >
                      {loading && !refreshing
                        ? "—"
                        : `${data.savedUnits}/${impactTarget}`}
                    </Text>
                  </View>
                  <ScalePressable
                    onPress={() => setShareOpen(true)}
                    scaleTo={0.88}
                    accessibilityLabel={pick(
                      "Bagikan kartu dampak lingkungan",
                      "Share eco impact card",
                    )}
                  >
                    <View
                      style={[
                        styles.impactShareBtn,
                        { backgroundColor: theme.secondary },
                      ]}
                    >
                      <Ionicons
                        name="share-social-outline"
                        size={14}
                        color={theme.primary}
                      />
                    </View>
                  </ScalePressable>
                </View>
              </View>

              <View style={styles.impactMetrics}>
                <View
                  style={[styles.impactBox, { backgroundColor: theme.freshSoft }]}
                >
                  <Text
                    style={[styles.impactValue, { color: theme.freshInk }]}
                    numberOfLines={1}
                  >
                    {loading && !refreshing ? "—" : data.savedUnits}
                  </Text>
                  <Text
                    style={[styles.impactLabel, { color: theme.freshInk }]}
                    numberOfLines={1}
                  >
                    {pick("Porsi", "Portions")}
                  </Text>
                </View>
                <View
                  style={[styles.impactBox, { backgroundColor: theme.secondary }]}
                >
                  <Text
                    style={[
                      styles.impactValue,
                      { color: theme.secondaryForeground },
                    ]}
                    numberOfLines={1}
                  >
                    {loading && !refreshing ? "—" : co2Label}
                  </Text>
                  <Text
                    style={[
                      styles.impactLabel,
                      { color: theme.secondaryForeground },
                    ]}
                    numberOfLines={1}
                  >
                    {pick("CO₂ dicegah", "CO₂ saved")}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <EcoTrendChart
            points={data.dailyTrend}
            loading={loading && !refreshing}
          />

          <View
            style={[
              styles.impactLeaderboardBar,
              {
                backgroundColor: theme.soonSoft,
                borderColor: isDark
                  ? "rgba(253, 224, 71, 0.22)"
                  : "rgba(217, 119, 6, 0.18)",
              },
            ]}
          >
            <View style={styles.impactLeaderboardLeft}>
              <Ionicons name="trophy" size={14} color={theme.soonInk} />
              <Text
                style={[styles.impactLeaderboardText, { color: theme.soonInk }]}
                numberOfLines={1}
              >
                {pick(
                  "Papan Peringkat Pahlawan Pangan",
                  "Food Hero Leaderboard",
                )}
              </Text>
            </View>
            <View style={styles.impactLeaderboardRight}>
              <Text
                style={[styles.impactLeaderboardCta, { color: theme.soonInk }]}
              >
                {pick("Peringkat", "Rankings")}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={theme.soonInk}
              />
            </View>
          </View>
        </View>
      </ScalePressable>

      {/* Compact Activity Summary */}
      <View style={styles.sectionHeader}>
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: theme.text }]}
        >
          {pick("Ringkasan", "Summary")}
        </Text>
      </View>
      {loading && !refreshing ? (
        <StatsGridSkeleton count={data.stats.length === 4 ? 4 : 3} />
      ) : (
        <View
          style={[
            styles.statsGridCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          {data.stats.map((item) => {
            const tone = getToneColors(item.tone);
            const label = statLabel(item.key, lang);
            return (
              <ScalePressable
                key={item.key}
                onPress={() => router.push(item.href)}
                scaleTo={0.94}
                accessibilityLabel={pick(
                  `${label}: ${item.value}. Lihat daftar`,
                  `${label}: ${item.value}. View list`,
                )}
                style={
                  data.stats.length === 4
                    ? styles.statCellTwo
                    : styles.statCellThree
                }
              >
                <View
                  style={[
                    styles.statCellInner,
                    { backgroundColor: theme.muted },
                  ]}
                >
                  <View
                    style={[styles.statMiniIcon, { backgroundColor: tone.bg }]}
                  >
                    {item.icon === "basket" || item.icon === "basket-outline" ? (
                      <BrandMark size={16} color={tone.ink} heartColor={tone.bg} />
                    ) : (
                      <Ionicons name={item.icon} size={15} color={tone.ink} />
                    )}
                  </View>
                  <RollingCounter
                    value={item.value}
                    locale={locale}
                    style={[styles.statCellValue, { color: theme.text }]}
                  />
                  <Text
                    style={[
                      styles.statCellLabel,
                      { color: theme.textSecondary },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                  >
                    {label}
                  </Text>
                </View>
              </ScalePressable>
            );
          })}
        </View>
      )}
      <ImpactShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        data={{
          organizationName:
            profile.organization_name || profile.full_name || "SisaBaik",
          role: profile.role,
          portions: data.savedUnits,
          completedCount,
        }}
      />
    </Screen>
  );
}

function PartnerVerificationCard({
  organizationName,
  phone,
  address,
  onEditProfile,
  onContactAdmin,
}: {
  organizationName: string;
  phone: string | null;
  address: string | null;
  onEditProfile: () => void;
  onContactAdmin: () => void;
}) {
  const theme = useTheme();
  const { pick } = useLanguage();

  const hasOrg = Boolean(organizationName?.trim());
  const hasPhone = Boolean(phone?.trim());
  const hasAddress = Boolean(address?.trim());
  const profileComplete = hasOrg && hasPhone && hasAddress;

  const steps = [
    {
      key: "org",
      done: hasOrg,
      title: pick("Data organisasi terdaftar", "Organization registered"),
      sub:
        organizationName ||
        pick("Lengkapi nama organisasi", "Add organization name"),
      onPress: hasOrg ? undefined : onEditProfile,
    },
    {
      key: "phone",
      done: hasPhone,
      title: pick("Nomor telepon aktif", "Active phone number"),
      sub: hasPhone
        ? phone!
        : pick(
            "Diperlukan agar penyedia bisa menghubungi saat penjemputan",
            "Needed so providers can reach you for pickup",
          ),
      onPress: hasPhone ? undefined : onEditProfile,
    },
    {
      key: "address",
      done: hasAddress,
      title: pick("Alamat organisasi", "Organization address"),
      sub: hasAddress
        ? address!
        : pick(
            "Membantu Admin memverifikasi lokasi lembaga Anda",
            "Helps Admin verify your organization location",
          ),
      onPress: hasAddress ? undefined : onEditProfile,
    },
    {
      key: "admin",
      done: false,
      pending: true,
      title: pick("Peninjauan Admin SisaBaik", "SisaBaik Admin review"),
      sub: profileComplete
        ? pick(
            "Data sudah lengkap — sedang menunggu persetujuan Admin",
            "Profile complete — awaiting Admin approval",
          )
        : pick(
            "Lengkapi data di atas agar proses verifikasi lebih cepat",
            "Complete the items above to speed up verification",
          ),
      onPress: onContactAdmin,
    },
  ];

  const doneCount = [hasOrg, hasPhone, hasAddress].filter(Boolean).length;
  const pct = Math.round((doneCount / 4) * 100);

  return (
    <View
      style={[
        styles.verifyCard,
        { backgroundColor: theme.card, borderColor: theme.soon },
      ]}
    >
      <View style={styles.verifyHeader}>
        <View
          style={[styles.verifyIconBox, { backgroundColor: theme.soonSoft }]}
        >
          <Ionicons
            name="shield-half-outline"
            size={20}
            color={theme.soonInk}
          />
        </View>
        <View style={styles.verifyTitleCopy}>
          <Text style={[styles.verifyTitle, { color: theme.text }]}>
            {pick("Langkah verifikasi mitra", "Partner verification checklist")}
          </Text>
          <Text style={[styles.verifySub, { color: theme.textSecondary }]}>
            {pick(
              "Setelah diverifikasi, Anda bisa klaim donasi & chat penyedia.",
              "Once verified, you can claim donations & message providers.",
            )}
          </Text>
        </View>
        <View
          style={[styles.verifyCountPill, { backgroundColor: theme.soonSoft }]}
        >
          <Text style={[styles.verifyCountText, { color: theme.soonInk }]}>
            {doneCount}/4
          </Text>
        </View>
      </View>

      <View
        style={[styles.verifyProgressTrack, { backgroundColor: theme.muted }]}
      >
        <View
          style={[
            styles.verifyProgressFill,
            {
              width: `${pct}%`,
              backgroundColor: profileComplete ? theme.fresh : theme.soon,
            },
          ]}
        />
      </View>

      <View style={styles.verifyList}>
        {steps.map((step, idx) => {
          const rowInner = (
            <View
              style={[
                styles.verifyRow,
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <View
                style={[
                  styles.verifyStepDot,
                  {
                    backgroundColor: step.done
                      ? theme.freshSoft
                      : step.pending
                        ? theme.soonSoft
                        : theme.muted,
                  },
                ]}
              >
                <Ionicons
                  name={
                    step.done
                      ? "checkmark"
                      : step.pending
                        ? "time-outline"
                        : "ellipse-outline"
                  }
                  size={14}
                  color={
                    step.done
                      ? theme.freshInk
                      : step.pending
                        ? theme.soonInk
                        : theme.textSecondary
                  }
                />
              </View>
              <View style={styles.verifyStepCopy}>
                <Text
                  style={[
                    styles.verifyStepTitle,
                    { color: step.done ? theme.textSecondary : theme.text },
                  ]}
                >
                  {step.title}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[styles.verifyStepSub, { color: theme.textSecondary }]}
                >
                  {step.sub}
                </Text>
              </View>
              {!step.done && step.onPress ? (
                <View
                  style={[
                    styles.verifyActionChip,
                    { backgroundColor: theme.secondary },
                  ]}
                >
                  <Text
                    style={[
                      styles.verifyActionChipText,
                      { color: theme.primary },
                    ]}
                  >
                    {step.pending ? pick("Chat", "Chat") : pick("Isi", "Add")}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color={theme.primary}
                  />
                </View>
              ) : null}
            </View>
          );

          if (!step.done && step.onPress) {
            return (
              <ScalePressable
                key={step.key}
                onPress={step.onPress}
                scaleTo={0.98}
              >
                {rowInner}
              </ScalePressable>
            );
          }

          return <View key={step.key}>{rowInner}</View>;
        })}
      </View>

      <View style={styles.verifyActions}>
        {!profileComplete ? (
          <ScalePressable onPress={onEditProfile} style={{ flex: 1 }}>
            <View
              style={[
                styles.verifyPrimaryBtn,
                { backgroundColor: theme.primary },
              ]}
            >
              <Ionicons
                name="create-outline"
                size={16}
                color={theme.primaryForeground}
              />
              <Text
                style={[
                  styles.verifyPrimaryText,
                  { color: theme.primaryForeground },
                ]}
              >
                {pick("Lengkapi profil", "Complete profile")}
              </Text>
            </View>
          </ScalePressable>
        ) : null}
        <ScalePressable onPress={onContactAdmin} style={{ flex: 1 }}>
          <View
            style={[
              profileComplete
                ? styles.verifyPrimaryBtn
                : styles.verifySecondaryBtn,
              profileComplete
                ? { backgroundColor: theme.primary }
                : {
                    backgroundColor: theme.secondary,
                    borderColor: theme.border,
                  },
            ]}
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={16}
              color={profileComplete ? theme.primaryForeground : theme.primary}
            />
            <Text
              style={[
                profileComplete
                  ? styles.verifyPrimaryText
                  : styles.verifySecondaryText,
                {
                  color: profileComplete
                    ? theme.primaryForeground
                    : theme.primary,
                },
              ]}
            >
              {profileComplete
                ? pick(
                    "Hubungi Admin untuk verifikasi",
                    "Message Admin for verification",
                  )
                : pick("Hubungi Admin", "Contact Admin")}
            </Text>
          </View>
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontFamily: jakartaFont("semibold"),
    fontSize: 13.5,
    lineHeight: 19,
  },

  /* Hero Impact Card internals */
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heroIdentity: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  greeting: {
    fontFamily: jakartaFont("semibold"),
    fontSize: 12,
  },
  rolePill: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.28)",
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  rolePillText: {
    color: "#FFFFFF",
    fontFamily: jakartaFont("bold"),
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  organization: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 19.5,
    lineHeight: 24.5,
    letterSpacing: -0.5,
  },
  stickerWrap: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  sticker: {
    width: 50,
    height: 50,
  },
  heroMetricLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  heroMetricCopy: {
    flex: 1,
    minWidth: 0,
  },
  heroMetricIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroMetricCoin: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  heroMetricLabel: {
    color: "rgba(255, 255, 255, 0.78)",
    fontFamily,
    fontSize: 11,
  },
  heroMetricValue: {
    color: "#FFFFFF",
    fontFamily: jakartaFont("bold"),
    fontSize: 13.5,
    marginTop: 0.5,
  },
  heroChipLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.34)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroChipVerified: {
    backgroundColor: "rgba(52, 211, 153, 0.24)",
    borderColor: "rgba(110, 231, 183, 0.5)",
  },
  heroChipPending: {
    backgroundColor: "rgba(251, 191, 36, 0.24)",
    borderColor: "rgba(253, 224, 71, 0.48)",
  },
  heroChipLinkText: {
    color: "#FFFFFF",
    fontFamily: jakartaFont("bold"),
    fontSize: 11.5,
  },
  heroCtaButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    paddingVertical: 9.5,
    paddingHorizontal: 12,
    gap: 9,
  },
  heroCtaIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCtaText: {
    flex: 1,
    color: "#1449B8",
    fontFamily: jakartaFont("extrabold"),
    fontSize: 14,
    letterSpacing: -0.2,
  },
  heroCtaArrow: {
    marginLeft: "auto",
  },

  /* Environmental Impact Tracker */
  impactCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 14,
    gap: 11,
    boxShadow: "0 4px 14px rgba(18, 52, 114, 0.04)",
  },
  impactMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  impactLeaderboardBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  impactLeaderboardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minWidth: 0,
  },
  impactLeaderboardText: {
    flex: 1,
    fontFamily: jakartaFont("bold"),
    fontSize: 12.5,
    letterSpacing: -0.15,
  },
  impactLeaderboardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  impactLeaderboardCta: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 12,
  },
  impactRingWrap: {
    width: 86,
    height: 86,
    alignItems: "center",
    justifyContent: "center",
  },
  impactRingCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  impactRingPct: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 15,
    letterSpacing: -0.4,
  },
  impactRight: {
    flex: 1,
    minWidth: 0,
    gap: 9,
  },
  impactTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  impactTopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  impactShareBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  impactTitle: {
    flex: 1,
    fontFamily: jakartaFont("extrabold"),
    fontSize: 14.5,
    letterSpacing: -0.25,
  },
  impactTargetPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  impactTargetText: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 11,
  },
  impactMetrics: {
    flexDirection: "row",
    gap: 8,
  },
  impactBox: {
    flex: 1,
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 1,
  },
  impactValue: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.4,
  },
  impactLabel: {
    fontFamily: jakartaFont("semibold"),
    fontSize: 11,
  },

  /* Section Headers */
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  heading: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 19,
    letterSpacing: -0.5,
  },
  seeAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  seeAllText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 13.5,
  },

  /* Quick Actions Icon Dock */
  quickDock: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    rowGap: 14,
    boxShadow: "0 4px 14px rgba(18, 52, 114, 0.04)",
  },
  quickTileWrapFour: {
    width: "25%",
  },
  quickTileWrapThree: {
    width: "33.333%",
  },
  quickTile: {
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 4,
  },
  quickIconBox: {
    width: 52,
    height: 52,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    fontFamily: jakartaFont("bold"),
    fontSize: 12,
    letterSpacing: -0.15,
    textAlign: "center",
  },

  /* Compact Activity Summary Grid */
  statsGridCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 8,
    boxShadow: "0 4px 14px rgba(18, 52, 114, 0.04)",
  },
  statCellTwo: {
    width: "50%",
    padding: 4,
  },
  statCellThree: {
    width: "33.333%",
    padding: 4,
  },
  statCellInner: {
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 4,
  },
  statMiniIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 1,
  },
  statCellValue: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 19,
    lineHeight: 23,
    letterSpacing: -0.4,
  },
  statCellLabel: {
    fontFamily: jakartaFont("semibold"),
    fontSize: 11.5,
    textAlign: "center",
  },

  /* Recent Donations — Horizontal Photo Carousel */
  carouselWrap: {
    gap: 4,
  },
  carouselBleed: {
    marginHorizontal: -20,
  },
  carouselContent: {
    paddingHorizontal: 20,
    gap: CAROUSEL_GAP,
    paddingTop: 2,
    paddingBottom: 6,
  },
  carouselItemWrap: {
    width: CAROUSEL_CARD_WIDTH,
  },
  carouselCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    boxShadow: "0 6px 18px rgba(18, 52, 114, 0.06)",
  },
  carouselMedia: {
    width: "100%",
    height: 126,
    position: "relative",
    overflow: "hidden",
  },
  carouselPhotoParallaxWrap: {
    width: "100%",
    height: "100%",
  },
  carouselPhoto: {
    width: "100%",
    height: "100%",
  },
  carouselPhotoPlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  floatingStatusPill: {
    position: "absolute",
    top: 9,
    left: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8.5,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  floatingPortionPill: {
    position: "absolute",
    bottom: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: "rgba(10, 22, 46, 0.72)",
  },
  floatingPortionText: {
    color: "#FFFFFF",
    fontFamily: jakartaFont("bold"),
    fontSize: 11,
  },
  carouselBody: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 6,
  },
  donationTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  carouselName: {
    flex: 1,
    fontFamily: jakartaFont("extrabold"),
    fontSize: 14.5,
    letterSpacing: -0.25,
  },
  carouselSubStatus: {
    fontFamily,
    fontSize: 12,
  },
  statusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 11,
  },

  /* Empty State */
  emptyCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  emptyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 17,
    letterSpacing: -0.3,
  },
  emptyBody: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    maxWidth: 300,
  },
  emptyCta: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
  },
  emptyCtaText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 14,
  },

  /* Unverified Partner Verification Checklist Card */
  verifyCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    boxShadow: "0 6px 18px rgba(18, 52, 114, 0.05)",
  },
  verifyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  verifyIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyTitleCopy: {
    flex: 1,
    gap: 2,
  },
  verifyTitle: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  verifySub: {
    fontFamily,
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  verifyCountPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifyCountText: {
    fontFamily: jakartaFont("extrabold"),
    fontSize: 12.5,
  },
  verifyProgressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: "hidden",
  },
  verifyProgressFill: {
    height: "100%",
    borderRadius: 999,
  },
  verifyList: {
    marginTop: 2,
  },
  verifyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 10,
  },
  verifyStepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyStepCopy: {
    flex: 1,
    gap: 2,
  },
  verifyStepTitle: {
    fontFamily: jakartaFont("bold"),
    fontSize: 13.5,
  },
  verifyStepSub: {
    fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  verifyActionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  verifyActionChipText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 11.5,
  },
  verifyActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  verifyPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  verifyPrimaryText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 13.5,
  },
  verifySecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  verifySecondaryText: {
    fontFamily: jakartaFont("bold"),
    fontSize: 13.5,
  },
});
