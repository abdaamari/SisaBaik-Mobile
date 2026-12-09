import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  stock: number;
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

const REDEEM_STATUS: Record<Redemption['status'], { label: string; bg: ThemeColor; ink: ThemeColor }> = {
  pending: { label: 'Menunggu', bg: 'soonSoft', ink: 'soonInk' },
  fulfilled: { label: 'Selesai', bg: 'secondary', ink: 'text' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function ProviderRewards() {
  const theme = useTheme();
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;

  const [points, setPoints] = useState(0);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [transactions, setTransactions] = useState<PointTx[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const [profileResult, rewardsResult, txResult, redemptionResult] = await Promise.all([
      supabase.from('profiles').select('points').eq('id', userId).single(),
      supabase.from('rewards').select('id, name, description, points_cost, stock').eq('is_active', true).order('points_cost', { ascending: true }),
      supabase.from('point_transactions').select('id, type, amount, description, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(15),
      supabase.from('reward_redemptions').select('id, points_spent, status, created_at, rewards(name)').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
    ]);

    if (profileResult.data) setPoints((profileResult.data as { points: number }).points ?? 0);
    if (rewardsResult.data) setRewards(rewardsResult.data as Reward[]);
    if (txResult.data) setTransactions(txResult.data as PointTx[]);
    if (redemptionResult.data) setRedemptions(redemptionResult.data as unknown as Redemption[]);

    const err = profileResult.error ?? rewardsResult.error ?? txResult.error ?? redemptionResult.error;
    if (err) console.warn('Gagal memuat hadiah:', err.message);
  }, [userId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const totals = useMemo(() => {
    let earned = 0;
    let redeemed = 0;
    for (const tx of transactions) {
      if (tx.type === 'earned') earned += tx.amount;
      else redeemed += tx.amount;
    }
    return { earned, redeemed };
  }, [transactions]);

  const confirmRedeem = (reward: Reward) => {
    if (points < reward.points_cost) {
      Alert.alert('Poin belum cukup', `Hadiah ini butuh ${reward.points_cost} poin. Poin Anda sekarang ${points}.`);
      return;
    }
    if (reward.stock <= 0) {
      Alert.alert('Stok habis', 'Hadiah ini sedang tidak tersedia.');
      return;
    }
    Alert.alert('Tukarkan hadiah?', `${reward.name}\n${reward.points_cost} poin akan dipotong. Permintaan menunggu persetujuan admin.`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Tukarkan', onPress: () => redeem(reward) },
    ]);
  };

  const redeem = async (reward: Reward) => {
    if (!userId) return;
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

      Alert.alert('Hadiah ditukarkan', `"${reward.name}" berhasil diajukan. Menunggu persetujuan admin.`);
      await Promise.all([load(), refreshProfile()]);
    } catch (error) {
      Alert.alert('Gagal menukar hadiah', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <Screen
      title="Hadiah & Poin"
      description={`Poin Anda saat ini ${points}. Tukarkan dengan hadiah menarik.`}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}
    >
      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : (
        <>
          <View style={styles.stats}>
            <Card style={styles.stat}>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Poin saat ini</Text>
              <Text style={[styles.statValue, { color: theme.text }]}>{points}</Text>
            </Card>
            <Card style={styles.stat}>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Terkumpul</Text>
              <Text style={[styles.statValue, { color: theme.text }]}>{totals.earned}</Text>
            </Card>
            <Card style={styles.stat}>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Ditukar</Text>
              <Text style={[styles.statValue, { color: theme.text }]}>{totals.redeemed}</Text>
            </Card>
          </View>

          <Text style={[styles.section, { color: theme.text }]}>Katalog hadiah</Text>
          {rewards.length === 0 ? (
            <Card>
              <Text style={[styles.empty, { color: theme.textSecondary }]}>Belum ada hadiah tersedia.</Text>
            </Card>
          ) : (
            rewards.map((reward) => {
              const busy = redeemingId === reward.id;
              const disabled = busy || reward.stock <= 0 || points < reward.points_cost;
              return (
                <Card key={reward.id}>
                  <Text style={[styles.name, { color: theme.text }]}>{reward.name}</Text>
                  {reward.description ? (
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>{reward.description}</Text>
                  ) : null}
                  <View style={styles.rewardFooter}>
                    <Text style={[styles.cost, { color: theme.text }]}>{reward.points_cost} poin</Text>
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>
                      {reward.stock > 0 ? `${reward.stock} tersedia` : 'Stok habis'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => confirmRedeem(reward)}
                    disabled={disabled}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      {
                        backgroundColor: disabled ? theme.muted : theme.primary,
                        opacity: busy ? 0.6 : pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={theme.primaryForeground} />
                    ) : (
                      <Text style={[styles.buttonLabel, { color: disabled ? theme.textSecondary : theme.primaryForeground }]}>
                        {points < reward.points_cost ? 'Poin kurang' : reward.stock <= 0 ? 'Stok habis' : 'Tukarkan'}
                      </Text>
                    )}
                  </Pressable>
                </Card>
              );
            })
          )}

          <Text style={[styles.section, { color: theme.text }]}>Riwayat penukaran</Text>
          {redemptions.length === 0 ? (
            <Card>
              <Text style={[styles.empty, { color: theme.textSecondary }]}>Belum ada penukaran hadiah.</Text>
            </Card>
          ) : (
            redemptions.map((item) => {
              const status = REDEEM_STATUS[item.status];
              return (
                <Card key={item.id}>
                  <View style={styles.row}>
                    <View style={styles.rowMain}>
                      <Text style={[styles.name, { color: theme.text }]}>{item.rewards?.name ?? 'Hadiah'}</Text>
                      <Text style={[styles.meta, { color: theme.textSecondary }]}>-{item.points_spent} poin</Text>
                    </View>
                    <Text style={[styles.badge, { backgroundColor: theme[status.bg], color: theme[status.ink] }]}>
                      {status.label}
                    </Text>
                  </View>
                </Card>
              );
            })
          )}

          <Text style={[styles.section, { color: theme.text }]}>Riwayat poin</Text>
          {transactions.length === 0 ? (
            <Card>
              <Text style={[styles.empty, { color: theme.textSecondary }]}>Belum ada transaksi poin.</Text>
            </Card>
          ) : (
            transactions.map((tx) => (
              <Card key={tx.id}>
                <View style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={[styles.meta, { color: theme.text }]}>{tx.description ?? (tx.type === 'earned' ? 'Poin masuk' : 'Poin ditukar')}</Text>
                    <Text style={[styles.metaSmall, { color: theme.textSecondary }]}>
                      {new Date(tx.created_at).toLocaleString('id-ID')}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: tx.type === 'earned' ? theme.text : theme.urgentInk }]}>
                    {tx.type === 'earned' ? '+' : '-'}{tx.amount}
                  </Text>
                </View>
              </Card>
            ))
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  stat: {
    flex: 1,
    gap: Spacing.one,
  },
  statLabel: {
    fontFamily,
    fontSize: 12,
  },
  statValue: {
    fontFamily,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
  },
  section: {
    fontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    marginTop: Spacing.two,
  },
  name: {
    fontFamily,
    fontSize: 17,
    fontWeight: '700',
  },
  meta: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  metaSmall: {
    fontFamily,
    fontSize: 12,
    lineHeight: 18,
  },
  rewardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cost: {
    fontFamily,
    fontSize: 15,
    fontWeight: '700',
  },
  button: {
    borderRadius: 999,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  buttonLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  rowMain: {
    flex: 1,
    gap: 2,
  },
  badge: {
    fontFamily,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  amount: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  empty: {
    fontFamily,
    fontSize: 15,
    lineHeight: 22,
  },
});
