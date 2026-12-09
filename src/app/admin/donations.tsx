import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { STATUS_LABEL, type DonationStatus } from '@/lib/donations';
import { supabase } from '@/lib/supabase';

type Row = { id: string; food_name: string; category: string; quantity: number; unit: string; status: DonationStatus; created_at: string; profiles: { organization_name: string } | null };

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor }> = {
  available: { bg: 'secondary', ink: 'text' },
  claimed: { bg: 'soonSoft', ink: 'soonInk' },
  delivered: { bg: 'muted', ink: 'textSecondary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function AdminDonations() {
  const theme = useTheme();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('donations')
      .select('id, food_name, category, quantity, unit, status, created_at, profiles!donations_provider_id_fkey(organization_name)')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      console.warn('Gagal memuat donasi:', error.message);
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
    <Screen title="Donasi" description="Semua donasi yang masuk ke SisaBaik." refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}>
      {loading ? <ActivityIndicator color={theme.primary} /> : rows.length === 0 ? (
        <Card><Text style={[styles.meta, { color: theme.textSecondary }]}>Belum ada donasi.</Text></Card>
      ) : rows.map((row) => {
        const tone = STATUS_TONE[row.status];
        return (
          <Card key={row.id}>
            <Text style={[styles.name, { color: theme.text }]}>{row.food_name}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{row.profiles?.organization_name ?? 'Penyedia'} · {row.category} · {row.quantity} {row.unit}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{new Date(row.created_at).toLocaleString('id-ID')}</Text>
            <View style={styles.badges}><Text style={[styles.badge, { backgroundColor: theme[tone.bg], color: theme[tone.ink] }]}>{STATUS_LABEL[row.status]}</Text></View>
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
