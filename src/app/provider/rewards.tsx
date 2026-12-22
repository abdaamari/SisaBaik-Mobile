import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Coin3D } from '@/components/coin-3d';
import { ConfettiBurst } from '@/components/confetti-burst';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { HeroCard, HeroGlassStrip } from '@/components/hero-card';
import { Pagination } from '@/components/pagination';
import { RollingCounter } from '@/components/rolling-counter';
import { Card, Screen } from '@/components/screen';
import { RewardsSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hapticSuccess } from '@/lib/haptics';
import { redemptionStatusLabel, useLanguage } from '@/lib/i18n';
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

const REDEEM_STATUS_TONE: Record<
  Redemption['status'],
  { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }
> = {
  pending: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  fulfilled: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function ProviderRewards() {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const { lang, locale, pick } = useLanguage();
  const toast = useToast();
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;

  const dateTimeFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale]
  );

  const formatDate = (value: string) => dateTimeFormat.format(new Date(value));
  const getRedeemStatusLabel = (status: Redemption['status']) =>
    status === 'fulfilled'
      ? redemptionStatusLabel('completed', lang)
      : redemptionStatusLabel(status, lang);

  const [activeTab, setActiveTab] = useState<RewardsTab>('catalog');
  const [txPage, setTxPage] = useState(1);
  const [redemptionPage, setRedemptionPage] = useState(1);
  const [rewardPage, setRewardPage] = useState(1);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<Reward | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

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
        if (!userId) throw new Error(pick('Silakan masuk.', 'Please sign in.'));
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
      [userId, txPage, redemptionPage, rewardPage, pick]
    ),
    empty
  );

  const { points, rewards, transactions, redemptions, totals } = data;

  const confirmRedeem = (reward: Reward) => {
    if (points < reward.points_cost) {
      Alert.alert(
        pick('Poin belum cukup', 'Not enough points'),
        pick(
          `Hadiah ini butuh ${reward.points_cost.toLocaleString(locale)} poin. Poin Anda sekarang ${points.toLocaleString(locale)}.`,
          `This reward requires ${reward.points_cost.toLocaleString(locale)} points. You currently have ${points.toLocaleString(locale)}.`
        )
      );
      return;
    }
    if (reward.stock <= 0) {
      Alert.alert(
        pick('Stok habis', 'Out of stock'),
        pick('Hadiah ini sedang tidak tersedia.', 'This reward is currently unavailable.')
      );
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
      hapticSuccess();
      setConfettiKey((k) => k + 1);
      toast.show({
        title: pick('Penukaran diajukan!', 'Redemption requested!'),
        message: pick(
          `"${reward.name}" menunggu persetujuan admin.`,
          `"${reward.name}" is awaiting admin approval.`
        ),
      });
      await Promise.all([
        load(),
        refreshProfile().catch(() => {
          Alert.alert(
            pick('Penukaran tersimpan', 'Redemption saved'),
            pick('Saldo profil akan diperbarui saat dimuat ulang.', 'Your profile balance will update when refreshed.')
          );
        }),
      ]);
    } catch (error) {
      Alert.alert(
        pick('Gagal menukar hadiah', 'Redemption failed'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setRedeemingId(null);
    }
  };

  const pending = loading && !refreshing;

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
          title: pick('Belum ada hadiah tersedia', 'No rewards available yet'),
          body: pick(
            'Katalog hadiah dari Admin akan tampil di sini begitu tersedia.',
            'The rewards catalog from Admin will appear here once available.'
          ),
        }
      : activeTab === 'redemptions'
        ? {
            icon: 'ticket-outline' as const,
            title: pick('Belum ada penukaran', 'No redemptions yet'),
            body: pick(
              'Hadiah yang Anda tukarkan beserta status persetujuannya akan tercatat di sini.',
              'Rewards you redeem and their approval status will appear here.'
            ),
          }
        : {
            icon: 'sparkles-outline' as const,
            title: pick('Belum ada riwayat poin', 'No points history yet'),
            body: pick(
              'Salurkan donasi makanan hingga selesai untuk mulai mengumpulkan poin kebaikan.',
              'Deliver a food donation to start earning kindness points.'
            ),
          };

  const cardShadow = isDark ? styles.cardShadowDark : styles.cardShadowLight;

  return (
    <View style={{ flex: 1 }}>
    <Screen
      title={pick('Hadiah & Poin', 'Rewards & Points')}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />}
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
              <Card key={reward.id} style={[styles.rewardCard, cardShadow]}>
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

                  {affordable && !outOfStock ? (
                    <View style={[styles.readyFloatingPill, { backgroundColor: theme.fresh }]}>
                      <Ionicons name="sparkles" size={11} color="#FFFFFF" />
                      <Text style={styles.readyFloatingText}>
                        {pick('Siap ditukar', 'Ready')}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.costFloatingPill}>
                    <Coin3D size={16} />
                    <Text style={styles.costFloatingText}>
                      {pick(
                        `${reward.points_cost.toLocaleString(locale)} poin`,
                        `${reward.points_cost.toLocaleString(locale)} pts`
                      )}
                    </Text>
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
                      {outOfStock
                        ? pick('Stok habis', 'Out of stock')
                        : pick(
                            `Stok ${reward.stock.toLocaleString(locale)}`,
                            `Stock ${reward.stock.toLocaleString(locale)}`
                          )}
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
                          {pick(
                            `Kurang ${missingPoints.toLocaleString(locale)} poin lagi`,
                            `${missingPoints.toLocaleString(locale)} more points needed`
                          )}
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

                  <SpringPressable
                    onPress={() => confirmRedeem(reward)}
                    disabled={disabled}
                    scaleTo={0.96}
                    haptic
                    style={[
                      styles.redeemButton,
                      {
                        backgroundColor: disabled ? theme.muted : theme.primary,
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
                            ? pick('Stok habis', 'Out of stock')
                            : affordable
                              ? pick('Tukarkan sekarang', 'Redeem now')
                              : pick('Poin belum cukup', 'Not enough points')}
                        </Text>
                      </>
                    )}
                  </SpringPressable>
                </View>
              </Card>
            );
          }

          if (row.kind === 'redemption') {
            const item = row.redemption;
            const statusTone = REDEEM_STATUS_TONE[item.status];
            return (
              <Card key={item.id} style={[styles.ledgerCard, cardShadow]}>
                <View style={[styles.ledgerAccentBar, { backgroundColor: theme[statusTone.dot] }]} />
                <View style={styles.row}>
                  <View style={[styles.ledgerIcon, { backgroundColor: theme[statusTone.bg] }]}>
                    <Ionicons name="gift-outline" size={20} color={theme[statusTone.ink]} />
                  </View>
                  <View style={styles.rowMain}>
                    <Text style={[styles.ledgerTitle, { color: theme.text }]} numberOfLines={1}>
                      {item.rewards?.name ?? pick('Hadiah', 'Reward')}
                    </Text>
                    <Text style={[styles.metaSmall, { color: theme.textSecondary }]}>
                      {pick(
                        `-${item.points_spent.toLocaleString(locale)} poin`,
                        `-${item.points_spent.toLocaleString(locale)} pts`
                      )}{' '}
                      · {formatDate(item.created_at)}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: theme[statusTone.bg] }]}>
                    <View style={[styles.statusDot, { backgroundColor: theme[statusTone.dot] }]} />
                    <Text style={[styles.statusText, { color: theme[statusTone.ink] }]}>
                      {getRedeemStatusLabel(item.status)}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          }

          const { tx } = row;
          const isEarned = tx.type === 'earned';
          return (
            <Card key={tx.id} style={[styles.ledgerCard, cardShadow]}>
              <View
                style={[
                  styles.ledgerAccentBar,
                  { backgroundColor: isEarned ? theme.fresh : theme.urgent },
                ]}
              />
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
                    {tx.description ??
                      (isEarned ? pick('Poin masuk', 'Points earned') : pick('Poin ditukar', 'Points redeemed'))}
                  </Text>
                  <Text style={[styles.metaSmall, { color: theme.textSecondary }]}>
                    {formatDate(tx.created_at)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.amountPill,
                    { backgroundColor: isEarned ? theme.freshSoft : theme.urgentSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.amount,
                      { color: isEarned ? theme.freshInk : theme.urgentInk },
                    ]}
                  >
                    {isEarned ? '+' : '-'}{tx.amount.toLocaleString(locale)}
                  </Text>
                </View>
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
        <RewardsSkeleton />
      ) : (
        <>
          {/* Points Wallet Hero Card */}
          <HeroCard>
            <View style={styles.walletTop}>
              <View style={styles.walletBadge}>
                <Coin3D size={14} />
                <Text style={styles.walletBadgeText}>
                  {pick('Saldo Poin Kebaikan', 'Kindness Points Balance')}
                </Text>
              </View>
              <View style={styles.walletPointsRow}>
                <Coin3D size={38} interactive />
                <View style={styles.walletPointsNumbers}>
                  <RollingCounter value={points} locale={locale} style={styles.walletPoints} />
                  <Text style={styles.walletUnit}>{pick('poin', 'pts')}</Text>
                </View>
              </View>
              <Text style={styles.walletHint}>
                {pick('+10 poin setiap donasi selesai disalurkan', '+10 points for every delivered donation')}
              </Text>
            </View>

            <View style={styles.walletStatsRow}>
              <HeroGlassStrip style={styles.walletStatStrip} contentStyle={styles.walletStatInner}>
                <View style={styles.walletStatIcon}>
                  <Ionicons name="trending-up" size={14} color="#81DB9F" />
                </View>
                <View style={styles.walletStatCopy}>
                  <Text style={styles.walletStatLabel} numberOfLines={1}>
                    {pick('Terkumpul', 'Earned')}
                  </Text>
                  <Text style={styles.walletStatValue} numberOfLines={1}>
                    {pick(
                      `${totals.earned.toLocaleString(locale)} poin`,
                      `${totals.earned.toLocaleString(locale)} pts`
                    )}
                  </Text>
                </View>
              </HeroGlassStrip>
              <HeroGlassStrip style={styles.walletStatStrip} contentStyle={styles.walletStatInner}>
                <View style={styles.walletStatIcon}>
                  <Ionicons name="gift" size={14} color="#FFEBB7" />
                </View>
                <View style={styles.walletStatCopy}>
                  <Text style={styles.walletStatLabel} numberOfLines={1}>
                    {pick('Ditukar', 'Redeemed')}
                  </Text>
                  <Text style={styles.walletStatValue} numberOfLines={1}>
                    {pick(
                      `${totals.redeemed.toLocaleString(locale)} poin`,
                      `${totals.redeemed.toLocaleString(locale)} pts`
                    )}
                  </Text>
                </View>
              </HeroGlassStrip>
            </View>
          </HeroCard>

          {/* Segmented Tab Switcher */}
          <View style={[styles.segmentBar, { backgroundColor: theme.muted }]}>
            {(
              [
                { key: 'catalog', label: pick('Katalog', 'Catalog'), count: data.rewardCount },
                { key: 'redemptions', label: pick('Penukaran', 'Redemptions'), count: data.redemptionCount },
                { key: 'history', label: pick('Riwayat', 'History'), count: data.txCount },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <SpringPressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  scaleTo={0.94}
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
                        {tab.count.toLocaleString(locale)}
                      </Text>
                    </View>
                  ) : null}
                </SpringPressable>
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
        title={pick('Tukarkan hadiah ini?', 'Redeem this reward?')}
        subtitle={
          redeemTarget
            ? `${redeemTarget.name} · ${pick(
                `${redeemTarget.points_cost.toLocaleString(locale)} poin`,
                `${redeemTarget.points_cost.toLocaleString(locale)} pts`
              )}`
            : undefined
        }
        bullets={
          redeemTarget
            ? [
                {
                  icon: 'sparkles',
                  text: pick(
                    `${redeemTarget.points_cost.toLocaleString(locale)} poin akan dipotong dari saldo Anda (${points.toLocaleString(locale)} poin).`,
                    `${redeemTarget.points_cost.toLocaleString(locale)} points will be deducted from your balance (${points.toLocaleString(locale)} pts).`
                  ),
                },
                {
                  icon: 'time-outline',
                  text: pick(
                    'Permintaan penukaran akan diproses dan disetujui oleh Admin.',
                    'Your redemption request will be reviewed and approved by an Admin.'
                  ),
                },
              ]
            : undefined
        }
        confirmLabel={pick('Ya, tukarkan sekarang', 'Yes, redeem now')}
        cancelLabel={pick('Batal', 'Cancel')}
        loading={redeemingId !== null}
        onConfirm={() => {
          if (redeemTarget) void redeem(redeemTarget);
        }}
        onClose={() => setRedeemTarget(null)}
      />
    </Screen>
    <ConfettiBurst burstKey={confettiKey} />
    </View>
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

  /* Points Wallet Hero Card internals */
  walletTop: {
    gap: 3,
  },
  walletBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 2,
  },
  walletBadgeText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11,
  },
  walletPointsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  walletPointsNumbers: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  walletPoints: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
  },
  walletUnit: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
  },
  walletHint: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily,
    fontSize: 11.5,
  },
  walletStatsRow: {
    flexDirection: 'row',
    gap: 9,
  },
  walletStatStrip: {
    flex: 1,
  },
  walletStatInner: {
    justifyContent: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8.5,
  },
  walletStatIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletStatCopy: {
    flex: 1,
    minWidth: 0,
  },
  walletStatLabel: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontFamily,
    fontSize: 11,
  },
  walletStatValue: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 13.5,
  },

  /* Segmented Tab Switcher */
  segmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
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
  readyFloatingPill: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  readyFloatingText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11,
  },
  /* Ledger Cards (Redemptions & History) */
  ledgerCard: {
    padding: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  ledgerAccentBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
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
  amountPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  amount: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14,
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
