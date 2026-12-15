import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getPointTotals } from '@/lib/point-totals';
import { supabase } from '@/lib/supabase';

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  stock: number;
  image_url: string | null;
};

type PointTx = {
  id: string;
  type: 'earned' | 'redeemed';
  amount: number;
  description: string | null;
  created_at: string;
};

type Redemption = {
  id: string;
  points_spent: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  created_at: string;
  rewards: { name: string } | null;
};

type RewardsTab = 'catalog' | 'redemptions' | 'history';

const dateTimeFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatDate(value: string) {
  return dateTimeFormat.format(new Date(value));
}

const REDEEM_STATUS: Record<
  Redemption['status'],
  { label: string; bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }
> = {
  pending: { label: 'Menunggu', bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  fulfilled: { label: 'Selesai', bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function ProviderRewards() {
  const theme = useTheme();
  const toast = useToast();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;

  const [activeTab, setActiveTab] = useState<RewardsTab>('catalog');
  const [txPage, setTxPage] = useState(1);
  const [redemptionPage, setRedemptionPage] = useState(1);
  const [rewardPage, setRewardPage] = useState(1);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<Reward | null>(null);

  const empty = {
    points: 0,
    rewards: [] as Reward[],
    transactions: [] as PointTx[],
    redemptions: [] as Redemption[],
    totals: { earned: 0, redeemed: 0 },
    txCount: 0,
    redemptionCount: 0,
    rewardCount: 0,
  };

  const { data, loading, refreshing, error, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!userId) throw new Error('Silakan masuk.');
        const [profileResult, rewardsResult, txResult, redemptionResult, totalsResult] =
          await Promise.all([
            supabase.from('profiles').select('points').eq('id', userId).abortSignal(signal).single(),
            supabase
              .from('rewards')
              .select('id, name, description, points_cost, stock, image_url', { count: 'exact' })
              .eq('is_active', true)
              .order('points_cost')
              .order('id')
              .range((rewardPage - 1) * 20, rewardPage * 20 - 1)
              .abortSignal(signal),
            supabase
              .from('point_transactions')
              .select('id, type, amount, description, created_at', { count: 'exact' })
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .order('id')
              .range((txPage - 1) * 20, txPage * 20 - 1)
              .abortSignal(signal),
            supabase
              .from('reward_redemptions')
              .select('id, points_spent, status, created_at, rewards(name)', { count: 'exact' })
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .order('id')
              .range((redemptionPage - 1) * 20, redemptionPage * 20 - 1)
              .abortSignal(signal),
            getPointTotals(supabase, userId, signal),
          ]);
        const err =
          profileResult.error ?? rewardsResult.error ?? txResult.error ?? redemptionResult.error;
        if (err) throw new Error(err.message);
        return {
          points: profileResult.data!.points as number,
          rewards: rewardsResult.data as Reward[],
          transactions: txResult.data as PointTx[],
          redemptions: redemptionResult.data as unknown as Redemption[],
          totals: totalsResult,
          txCount: txResult.count ?? 0,
          redemptionCount: redemptionResult.count ?? 0,
          rewardCount: rewardsResult.count ?? 0,
        };
      },
      [userId, txPage, redemptionPage, rewardPage]
    ),
    empty
  );

  const { points, rewards, transactions, redemptions, totals } = data;

  const confirmRedeem = (reward: Reward) => {
    if (points < reward.points_cost) {
      Alert.alert(
        'Poin belum cukup',
        `Hadiah ini butuh ${reward.points_cost} poin. Poin Anda sekarang ${points}.`
      );
      return;
    }
    if (reward.stock <= 0) {
      Alert.alert('Stok habis', 'Hadiah ini sedang tidak tersedia.');
      return;
    }
    setRedeemTarget(reward);
  };

  const redeem = async (reward: Reward) => {
    if (!userId || redeemingId) return;
    setRedeemingId(reward.id);
    try {
      // DB trigger memvalidasi harga/stok dan memotong poin secara atomik.
      const { error } = await supabase.from('reward_redemptions').insert({
        user_id: userId,
        reward_id: reward.id,
        points_spent: reward.points_cost,
        status: 'pending',
      });
      if (error) throw error;

      setRedeemTarget(null);
      toast.show({
        title: 'Penukaran diajukan',
        message: `"${reward.name}" menunggu persetujuan admin.`,
      });
      await Promise.all([
        load(),
        refreshProfile().catch(() => {
          Alert.alert('Penukaran tersimpan', 'Saldo profil akan diperbarui saat dimuat ulang.');
        }),
      ]);
    } catch (error) {
      Alert.alert('Gagal menukar hadiah', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setRedeemingId(null);
    }
  };

  const pending = loading && !refreshing;
  const heroBg = isDark ? '#17325C' : theme.primary;

  type ListRow =
    | { id: string; kind: 'reward'; reward: Reward }
    | { id: string; kind: 'redemption'; redemption: Redemption }
    | { id: string; kind: 'tx'; tx: PointTx };

  const activeRows: ListRow[] = pending
    ? []
    : activeTab === 'catalog'
      ? rewards.map((reward) => ({ id: `r:${reward.id}`, kind: 'reward', reward }))
      : activeTab === 'redemptions'
        ? redemptions.map((redemption) => ({
            id: `d:${redemption.id}`,
            kind: 'redemption',
            redemption,
          }))
        : transactions.map((tx) => ({ id: `t:${tx.id}`, kind: 'tx', tx }));

  const activePagination = pending
    ? undefined
    : activeTab === 'catalog'
      ? <Pagination page={rewardPage} total={data.rewardCount} onChange={setRewardPage} />
      : activeTab === 'redemptions'
        ? <Pagination page={redemptionPage} total={data.redemptionCount} onChange={setRedemptionPage} />
        : <Pagination page={txPage} total={data.txCount} onChange={setTxPage} />;

  const emptyConfig =
    activeTab === 'catalog'
      ? {
          icon: 'gift-outline' as const,
          title: 'Belum ada hadiah tersedia',
          body: 'Katalog hadiah dari Admin akan tampil di sini begitu tersedia.',
        }
      : activeTab === 'redemptions'
        ? {
            icon: 'ticket-outline' as const,
            title: 'Belum ada penukaran',
            body: 'Hadiah yang Anda tukarkan beserta status persetujuannya akan tercatat di sini.',
          }
        : {
            icon: 'sparkles-outline' as const,
            title: 'Belum ada riwayat poin',
            body: 'Catat donasi makanan untuk mulai mengumpulkan poin kebaikan.',
          };

  return (
    <Screen
      title="Hadiah & Poin"
      description="Kumpulkan poin dari setiap donasi dan tukarkan dengan hadiah menarik."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />}
      list={{
        data: activeRows,
        renderItem: ({ item: row }) => {
          if (row.kind === 'reward') {
            const { reward } = row;
            const busy = redeemingId === reward.id;
            const outOfStock = reward.stock <= 0;
            const affordable = points >= reward.points_cost;
            const disabled = busy || outOfStock || !affordable;
            const progressRatio = Math.min(1, reward.points_cost > 0 ? points / reward.points_cost : 1);
            const missingPoints = Math.max(0, reward.points_cost - points);

            return (
              <Card key={reward.id} style={styles.rewardCard}>
                <View style={styles.rewardMediaWrap}>
                  {reward.image_url ? (
                    <Image
                      source={reward.image_url}
                      cachePolicy="memory-disk"
                      contentFit="cover"
                      style={styles.rewardImage}
                      accessibilityLabel={reward.name}
                    />
                  ) : (
                    <View style={[styles.rewardPlaceholder, { backgroundColor: theme.secondary }]}>
                      <Ionicons name="gift" size={38} color={theme.primary} />
                    </View>
                  )}

                  <View style={styles.costFloatingPill}>
                    <Ionicons name="sparkles" size={13} color="#FFEBB7" />
                    <Text style={styles.costFloatingText}>{reward.points_cost} poin</Text>
                  </View>

                  <View
                    style={[
                      styles.stockFloatingPill,
                      {
                        backgroundColor: outOfStock ? theme.urgentSoft : theme.freshSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.stockFloatingText,
                        { color: outOfStock ? theme.urgentInk : theme.freshInk },
                      ]}
                    >
                      {outOfStock ? 'Stok habis' : `Stok ${reward.stock}`}
                    </Text>
                  </View>
                </View>

                <View style={styles.rewardBody}>
                  <Text style={[styles.rewardName, { color: theme.text }]}>{reward.name}</Text>
                  {reward.description ? (
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>
                      {reward.description}
                    </Text>
                  ) : null}

                  {!affordable && !outOfStock ? (
                    <View style={styles.progressSection}>
                      <View style={styles.progressHeader}>
                        <Text style={[styles.progressLabel, { color: theme.textSecondary }]}>
                          Kurang {missingPoints} poin lagi
                        </Text>
                        <Text style={[styles.progressPct, { color: theme.primary }]}>
                          {Math.round(progressRatio * 100)}%
                        </Text>
                      </View>
                      <View style={[styles.progressTrack, { backgroundColor: theme.muted }]}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.max(6, progressRatio * 100)}%`,
                              backgroundColor: theme.primary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => confirmRedeem(reward)}
                    disabled={disabled}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.redeemButton,
                      {
                        backgroundColor: disabled ? theme.muted : theme.primary,
                        opacity: pressed && !disabled ? 0.85 : 1,
                      },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={theme.primaryForeground} size="small" />
                    ) : (
                      <>
                        <Ionicons
                          name={
                            outOfStock
                              ? 'ban-outline'
                              : affordable
                                ? 'gift-outline'
                                : 'lock-closed-outline'
                          }
                          size={17}
                          color={disabled ? theme.textSecondary : theme.primaryForeground}
                        />
                        <Text
                          style={[
                            styles.redeemButtonText,
                            { color: disabled ? theme.textSecondary : theme.primaryForeground },
                          ]}
                        >
                          {outOfStock
                            ? 'Stok habis'
                            : affordable
                              ? 'Tukarkan sekarang'
                              : 'Poin belum cukup'}
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </Card>
            );
          }

          if (row.kind === 'redemption') {
            const item = row.redemption;
            const status = REDEEM_STATUS[item.status];
            return (
              <Card key={item.id} style={styles.ledgerCard}>
                <View style={styles.row}>
                  <View style={[styles.ledgerIcon, { backgroundColor: theme[status.bg] }]}>
                    <Ionicons name="gift-outline" size={20} color={theme[status.ink]} />
                  </View>
                  <View style={styles.rowMain}>
                    <Text style={[styles.ledgerTitle, { color: theme.text }]} numberOfLines={1}>
                      {item.rewards?.name ?? 'Hadiah'}
                    </Text>
                    <Text style={[styles.metaSmall, { color: theme.textSecondary }]}>
                      -{item.points_spent} poin · {formatDate(item.created_at)}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: theme[status.bg] }]}>
                    <View style={[styles.statusDot, { backgroundColor: theme[status.dot] }]} />
                    <Text style={[styles.statusText, { color: theme[status.ink] }]}>
                      {status.label}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          }

          const { tx } = row;
          const isEarned = tx.type === 'earned';
          return (
            <Card key={tx.id} style={styles.ledgerCard}>
              <View style={styles.row}>
                <View
                  style={[
                    styles.ledgerIcon,
                    { backgroundColor: isEarned ? theme.freshSoft : theme.urgentSoft },
                  ]}
                >
                  <Ionicons
                    name={isEarned ? 'arrow-down-outline' : 'arrow-up-outline'}
                    size={19}
                    color={isEarned ? theme.freshInk : theme.urgentInk}
                  />
                </View>
                <View style={styles.rowMain}>
                  <Text style={[styles.ledgerTitle, { color: theme.text }]} numberOfLines={2}>
                    {tx.description ?? (isEarned ? 'Poin masuk' : 'Poin ditukar')}
                  </Text>
                  <Text style={[styles.metaSmall, { color: theme.textSecondary }]}>
                    {formatDate(tx.created_at)}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.amount,
                    { color: isEarned ? theme.freshInk : theme.urgentInk },
                  ]}
                >
                  {isEarned ? '+' : '-'}{tx.amount}
                </Text>
              </View>
            </Card>
          );
        },
        ListFooterComponent: activePagination,
      }}
    >
      {error ? (
        <View style={[styles.errorBanner, { backgroundColor: theme.urgentSoft, borderColor: theme.urgent }]}>
          <Ionicons name="alert-circle" size={18} color={theme.urgentInk} />
          <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.urgentInk }]}>
            {error}
          </Text>
        </View>
      ) : null}

      {pending ? (
        <ListSkeleton />
      ) : (
        <>
          {/* Points Wallet Hero Card */}
          <View
            style={[
              styles.walletCard,
              { backgroundColor: heroBg },
              isDark ? styles.walletShadowDark : styles.walletShadowLight,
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
              <Circle cx={318} cy={28} r={96} fill="#FFEBB7" fillOpacity={0.14} />
              <Circle cx={42} cy={182} r={74} fill="#FFFFFF" fillOpacity={0.07} />
              <Path
                d="M-10 155 C 90 120, 200 195, 370 125 L 370 210 L -10 210 Z"
                fill="#0A2766"
                fillOpacity={0.22}
              />
            </Svg>

            <View style={styles.walletTop}>
              <View style={styles.walletBadge}>
                <Ionicons name="sparkles" size={13} color="#FFEBB7" />
                <Text style={styles.walletBadgeText}>Saldo Poin Kebaikan</Text>
              </View>
              <View style={styles.walletPointsRow}>
                <Text style={styles.walletPoints}>{points}</Text>
                <Text style={styles.walletUnit}>poin</Text>
              </View>
              <Text style={styles.walletHint}>+10 poin setiap donasi berhasil dicatat</Text>
            </View>

            <View style={styles.walletStatsRow}>
              <View style={styles.walletStatBox}>
                <View style={styles.walletStatIcon}>
                  <Ionicons name="trending-up" size={15} color="#81DB9F" />
                </View>
                <View>
                  <Text style={styles.walletStatLabel}>Terkumpul</Text>
                  <Text style={styles.walletStatValue}>{totals.earned} poin</Text>
                </View>
              </View>
              <View style={styles.walletStatBox}>
                <View style={styles.walletStatIcon}>
                  <Ionicons name="gift" size={15} color="#FFEBB7" />
                </View>
                <View>
                  <Text style={styles.walletStatLabel}>Ditukar</Text>
                  <Text style={styles.walletStatValue}>{totals.redeemed} poin</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Segmented Tab Switcher */}
          <View style={[styles.segmentBar, { backgroundColor: theme.muted, borderColor: theme.border }]}>
            {(
              [
                { key: 'catalog', label: 'Katalog', count: data.rewardCount },
                { key: 'redemptions', label: 'Penukaran', count: data.redemptionCount },
                { key: 'history', label: 'Riwayat', count: data.txCount },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[
                    styles.segmentItem,
                    selected && [
                      styles.segmentItemActive,
                      { backgroundColor: theme.card },
                    ],
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: selected ? theme.primary : theme.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                  {tab.count > 0 ? (
                    <View
                      style={[
                        styles.segmentCount,
                        { backgroundColor: selected ? theme.secondary : theme.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentCountText,
                          { color: selected ? theme.primary : theme.textSecondary },
                        ]}
                      >
                        {tab.count}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {activeRows.length === 0 ? (
            <Card>
              <View style={styles.emptyBox}>
                <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
                  <Ionicons name={emptyConfig.icon} size={26} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>{emptyConfig.title}</Text>
                <Text style={[styles.empty, { color: theme.textSecondary }]}>{emptyConfig.body}</Text>
              </View>
            </Card>
          ) : null}
        </>
      )}

      <ConfirmSheet
        visible={redeemTarget !== null}
        tone="primary"
        icon="gift-outline"
        title="Tukarkan hadiah ini?"
        subtitle={
          redeemTarget ? `${redeemTarget.name} · ${redeemTarget.points_cost} poin` : undefined
        }
        bullets={
          redeemTarget
            ? [
                { icon: 'sparkles', text: `${redeemTarget.points_cost} poin akan dipotong dari saldo Anda (${points} poin).` },
                { icon: 'time-outline', text: 'Permintaan penukaran akan diproses dan disetujui oleh Admin.' },
              ]
            : undefined
        }
        confirmLabel="Ya, tukarkan sekarang"
        cancelLabel="Batal"
        loading={redeemingId !== null}
        onConfirm={() => {
          if (redeemTarget) void redeem(redeemTarget);
        }}
        onClose={() => setRedeemTarget(null)}
      />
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
  },

  /* Points Wallet Hero Card */
  walletCard: {
    borderRadius: 26,
    padding: 20,
    gap: 18,
    overflow: 'hidden',
  },
  walletShadowLight: {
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
  walletShadowDark: {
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
  walletTop: {
    gap: 4,
  },
  walletBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 4,
  },
  walletBadgeText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  walletPointsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  walletPoints: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
  },
  walletUnit: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: jakartaFont('bold'),
    fontSize: 17,
  },
  walletHint: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily,
    fontSize: 12.5,
  },
  walletStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  walletStatBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  walletStatIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletStatLabel: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontFamily,
    fontSize: 11.5,
  },
  walletStatValue: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14.5,
  },

  /* Segmented Tab Switcher */
  segmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  segmentItemActive: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: {
        elevation: 2,
      },
      default: {
        boxShadow: '0 2px 6px rgba(14, 36, 71, 0.08)',
      },
    }),
  },
  segmentLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
  },
  segmentCount: {
    minWidth: 20,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentCountText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11,
  },

  /* Reward Catalog Cards */
  rewardCard: {
    padding: 12,
    gap: 12,
    borderRadius: Theme.radiusXL,
  },
  rewardMediaWrap: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
  },
  rewardImage: {
    width: '100%',
    height: 156,
  },
  rewardPlaceholder: {
    width: '100%',
    height: 124,
    alignItems: 'center',
    justifyContent: 'center',
  },
  costFloatingPill: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14, 36, 71, 0.82)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  costFloatingText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12.5,
  },
  stockFloatingPill: {
    position: 'absolute',
    right: 10,
    top: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stockFloatingText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  rewardBody: {
    paddingHorizontal: 4,
    gap: 10,
  },
  rewardName: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 17,
    letterSpacing: -0.3,
  },
  progressSection: {
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12,
  },
  progressPct: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 999,
  },
  redeemButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    marginTop: 2,
  },
  redeemButtonText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14.5,
  },

  /* Ledger Cards (Redemptions & History) */
  ledgerCard: {
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ledgerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  ledgerTitle: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
    letterSpacing: -0.2,
  },
  meta: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
  },
  metaSmall: {
    fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  amount: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
  },

  /* Empty State */
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
  },
  empty: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 280,
  },
});
