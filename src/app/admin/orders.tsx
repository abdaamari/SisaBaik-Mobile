import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  status: 'pending' | 'in_transit' | 'completed' | 'cancelled';
  claimed_at: string;
  donations: { food_name: string; profiles: { organization_name: string } | null } | null;
  profiles: { organization_name: string } | null;
};

const STATUS: Record<Row['status'], { label: string; bg: ThemeColor; ink: ThemeColor }> = {
  pending: { label: 'Menunggu', bg: 'soonSoft', ink: 'soonInk' },
  in_transit: { label: 'Dalam pengiriman', bg: 'secondary', ink: 'text' },
  completed: { label: 'Selesai', bg: 'muted', ink: 'textSecondary' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function AdminOrders() {
  const theme = useTheme();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select('id, status, claimed_at, donations!inner(food_name, profiles!donations_provider_id_fkey(organization_name)), profiles!orders_partner_id_fkey(organization_name)')
      .order('claimed_at', { ascending: false })
      .limit(100);
    if (error) {
      console.warn('Gagal memuat pesanan:', error.message);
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

  return (
    <Screen title="Pesanan" description="Semua pesanan penyaluran." refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}>
      {loading ? <ActivityIndicator color={theme.primary} /> : rows.length === 0 ? (
        <Card><Text style={[styles.meta, { color: theme.textSecondary }]}>Belum ada pesanan.</Text></Card>
      ) : rows.map((row) => {
        const status = STATUS[row.status];
        return (
          <Card key={row.id}>
            <Text style={[styles.name, { color: theme.text }]}>{row.donations?.food_name ?? 'Donasi'}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>Penyedia: {row.donations?.profiles?.organization_name ?? '-'}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>Mitra: {row.profiles?.organization_name ?? '-'}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{new Date(row.claimed_at).toLocaleString('id-ID')}</Text>
            <View style={styles.badges}><Text style={[styles.badge, { backgroundColor: theme[status.bg], color: theme[status.ink] }]}>{status.label}</Text></View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily, fontSize: 17, fontWeight: '700' },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  badge: { fontFamily, borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
});
