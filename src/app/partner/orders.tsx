import { useCallback, useEffect, useState } from 'react';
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

type OrderStatus = 'pending' | 'in_transit' | 'completed' | 'cancelled';

type OrderRow = {
  id: string;
  status: OrderStatus;
  claimed_at: string;
  donation_id: string;
  donations: {
    food_name: string;
    category: string;
    quantity: number;
    unit: string;
    pickup_address: string;
    profiles: { organization_name: string } | null;
  } | null;
};

const STATUS: Record<OrderStatus, { label: string; bg: ThemeColor; ink: ThemeColor }> = {
  pending: { label: 'Menunggu penjemputan', bg: 'soonSoft', ink: 'soonInk' },
  in_transit: { label: 'Dalam pengiriman', bg: 'secondary', ink: 'text' },
  completed: { label: 'Selesai', bg: 'muted', ink: 'textSecondary' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function PartnerOrders() {
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id;

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('orders')
      .select(
        'id, status, claimed_at, completed_at, donation_id, donations!inner(id, food_name, category, quantity, unit, expiry_time, pickup_address, profiles!donations_provider_id_fkey(organization_name))',
      )
      .eq('partner_id', userId)
      .order('claimed_at', { ascending: false })
      .limit(50);

    if (error) {
      console.warn('Gagal memuat pesanan:', error.message);
      return;
    }
    setOrders((data ?? []) as unknown as OrderRow[]);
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

  const updateStatus = async (order: OrderRow, next: 'in_transit' | 'completed' | 'cancelled') => {
    setUpdatingId(order.id);
    try {
      const { data, error } = await supabase.rpc('update_order_status', {
        p_order_id: order.id,
        p_new_status: next,
      });
      const result = data as { success: boolean; error?: string } | null;
      if (error) throw error;
      if (!result?.success) throw new Error(result?.error ?? 'Gagal memperbarui status');

      await load();
      Alert.alert('Status diperbarui', `Pesanan sekarang berstatus ${STATUS[next].label.toLowerCase()}.`);
    } catch (error) {
      Alert.alert('Gagal memperbarui pesanan', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setUpdatingId(null);
    }
  };

  const confirmUpdate = (order: OrderRow, next: 'in_transit' | 'completed' | 'cancelled') => {
    Alert.alert(
      next === 'in_transit' ? 'Mulai pengiriman?' : next === 'completed' ? 'Tandai selesai?' : 'Batalkan pesanan?',
      next === 'completed'
        ? 'Lakukan ini setelah makanan sampai ke penerima. Status tidak bisa diubah lagi.'
        : next === 'cancelled'
          ? 'Pesanan dibatalkan dan tidak bisa dilanjutkan lagi.'
          : 'Pastikan makanan sudah Anda jemput.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: next === 'in_transit' ? 'Mulai' : next === 'completed' ? 'Selesai' : 'Batalkan',
          style: next === 'cancelled' ? 'destructive' : 'default',
          onPress: () => updateStatus(order, next),
        },
      ],
    );
  };

  return (
    <Screen
      title="Pesanan saya"
      description="Pantau tiap donasi yang Anda klaim, dari penjemputan sampai makanan sampai."
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />
      }
    >
      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : orders.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Belum ada pesanan. Klaim donasi dari menu Donasi tersedia, lalu kelola di sini.
          </Text>
        </Card>
      ) : (
        orders.map((order) => {
          const donation = order.donations;
          const status = STATUS[order.status];
          const busy = updatingId === order.id;
          return (
            <Card key={order.id}>
              <Text style={[styles.name, { color: theme.text }]}>{donation?.food_name ?? 'Donasi'}</Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]}>
                {donation?.profiles?.organization_name ?? 'Penyedia'}
                {donation ? ` · ${donation.category} · ${donation.quantity} ${donation.unit}` : ''}
              </Text>
              {donation ? (
                <Text style={[styles.meta, { color: theme.textSecondary }]}>{donation.pickup_address}</Text>
              ) : null}

              <View style={styles.footer}>
                <Text style={[styles.badge, { backgroundColor: theme[status.bg], color: theme[status.ink] }]}>
                  {status.label}
                </Text>
                {busy ? <ActivityIndicator color={theme.primary} /> : null}
              </View>

              {(order.status === 'pending' || order.status === 'in_transit') && !busy ? (
                <View style={styles.actions}>
                  <ActionButton
                    label={order.status === 'pending' ? 'Mulai pengiriman' : 'Tandai selesai'}
                    onPress={() =>
                      confirmUpdate(order, order.status === 'pending' ? 'in_transit' : 'completed')
                    }
                  />
                  <ActionButton label="Batalkan pesanan" danger onPress={() => confirmUpdate(order, 'cancelled')} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

function ActionButton({
  label,
  onPress,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: danger ? theme.destructiveSoft : theme.primary,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.actionLabel,
          { color: danger ? theme.destructiveInk : theme.primaryForeground },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  name: {
    fontFamily,
    fontSize: 18,
    fontWeight: '700',
  },
  meta: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  actionLabel: {
    fontFamily,
    fontSize: 13,
    fontWeight: '700',
  },
});
