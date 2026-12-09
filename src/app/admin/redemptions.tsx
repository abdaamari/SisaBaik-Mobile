import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  points_spent: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  created_at: string;
  rewards: { name: string } | null;
  profiles: { organization_name: string } | null;
};

const STATUS: Record<Row['status'], { label: string; bg: ThemeColor; ink: ThemeColor }> = {
  pending: { label: 'Menunggu', bg: 'soonSoft', ink: 'soonInk' },
  fulfilled: { label: 'Selesai', bg: 'secondary', ink: 'text' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function AdminRedemptions() {
  const theme = useTheme();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Row['status']>('pending');

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .select('id, points_spent, status, created_at, rewards(name), profiles!reward_redemptions_user_id_fkey(organization_name)')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      console.warn('Gagal memuat penukaran:', error.message);
      return;
    }
    setRows((data ?? []) as unknown as Row[]);
  }, []);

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

  const visible = useMemo(() => (filter === 'all' ? rows : rows.filter((r) => r.status === filter)), [rows, filter]);

  const updateStatus = async (row: Row, status: 'fulfilled' | 'cancelled') => {
    setBusyId(row.id);
    try {
      const { error } = await supabase.from('reward_redemptions').update({ status }).eq('id', row.id);
      if (error) throw error;
      setRows((current) => current.map((r) => (r.id === row.id ? { ...r, status } : r)));
    } catch (error) {
      Alert.alert('Gagal memperbarui penukaran', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  const confirm = (row: Row, status: 'fulfilled' | 'cancelled') => {
    const label = status === 'fulfilled' ? 'Selesaikan' : 'Batalkan';
    Alert.alert(`${label} penukaran?`, status === 'cancelled' ? 'Poin akan dikembalikan ke penyedia.' : 'Pastikan hadiah sudah diserahkan. Stok akan dikurangi.', [
      { text: 'Kembali', style: 'cancel' },
      { text: label, style: status === 'cancelled' ? 'destructive' : 'default', onPress: () => updateStatus(row, status) },
    ]);
  };

  const filters: { value: 'all' | Row['status']; label: string }[] = [
    { value: 'pending', label: 'Menunggu' },
    { value: 'fulfilled', label: 'Selesai' },
    { value: 'cancelled', label: 'Dibatalkan' },
    { value: 'all', label: 'Semua' },
  ];

  return (
    <Screen
      title="Penukaran hadiah"
      description="Setujui atau batalkan permintaan penukaran poin."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}
    >
      <View style={styles.filters}>
        {filters.map((item) => {
          const selected = filter === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFilter(item.value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.card, borderColor: selected ? theme.primary : theme.border }]}
            >
              <Text style={[styles.chipLabel, { color: selected ? theme.primaryForeground : theme.text }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? <ActivityIndicator color={theme.primary} /> : visible.length === 0 ? (
        <Card><Text style={[styles.meta, { color: theme.textSecondary }]}>Tidak ada penukaran untuk filter ini.</Text></Card>
      ) : visible.map((row) => {
        const status = STATUS[row.status];
        const busy = busyId === row.id;
        return (
          <Card key={row.id}>
            <Text style={[styles.name, { color: theme.text }]}>{row.rewards?.name ?? 'Hadiah'}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{row.profiles?.organization_name ?? 'Penyedia'} · {row.points_spent} poin</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{new Date(row.created_at).toLocaleString('id-ID')}</Text>
            <View style={styles.badges}><Text style={[styles.badge, { backgroundColor: theme[status.bg], color: theme[status.ink] }]}>{status.label}</Text></View>
            {row.status === 'pending' ? (
              <View style={styles.actions}>
                <Pressable onPress={() => confirm(row, 'fulfilled')} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.button, { backgroundColor: theme.primary, opacity: busy ? 0.5 : pressed ? 0.85 : 1 }]}>
                  <Text style={[styles.buttonLabel, { color: theme.primaryForeground }]}>Selesaikan</Text>
                </Pressable>
                <Pressable onPress={() => confirm(row, 'cancelled')} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.button, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, opacity: busy ? 0.5 : pressed ? 0.85 : 1 }]}>
                  <Text style={[styles.buttonLabel, { color: theme.text }]}>Batalkan</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  chipLabel: { fontFamily, fontSize: 13, fontWeight: '700' },
  name: { fontFamily, fontSize: 17, fontWeight: '700' },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  badge: { fontFamily, borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  button: { flex: 1, borderRadius: 999, paddingVertical: Spacing.two, alignItems: 'center' },
  buttonLabel: { fontFamily, fontSize: 14, fontWeight: '700' },
});
