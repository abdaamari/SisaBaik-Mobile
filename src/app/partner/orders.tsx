import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ConfettiBurst } from '@/components/confetti-burst';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Freshness } from '@/components/freshness';
import { Pagination } from '@/components/pagination';
import { PickupMap } from '@/components/pickup-map';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { categoryLabel, orderStatusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { hapticSuccess } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';

type OrderStatus = 'pending' | 'in_transit' | 'completed' | 'cancelled';

type OrderRow = {
  id: string;
  status: OrderStatus;
  claimed_at: string;
  completed_at: string | null;
  donation_id: string;
  donations: {
    food_name: string;
    category: string;
    quantity: number;
    unit: string;
    pickup_address: string;
    expiry_time: string;
    latitude: number | null;
    longitude: number | null;
    profiles: { organization_name: string } | null;
  } | null;
};

const STATUS_TONE: Record<OrderStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  pending: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  in_transit: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  completed: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function PartnerOrders() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  return <OrdersList key={status ?? 'all'} status={status} />;
}

function OrdersList({ status }: { status?: string }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const router = useRouter();
  const toast = useToast();
  const { session } = useAuth();
  const userId = session?.user.id;

  const dateTimeFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale]
  );

  const formatTime = (value: string) => dateTimeFormat.format(new Date(value));
  const getOrderStatusLabel = (s: OrderStatus) =>
    s === 'pending' ? pick('Menunggu jemput', 'Awaiting pickup') : orderStatusLabel(s, lang);

  const orderSteps: { status: OrderStatus; label: string }[] = [
    { status: 'pending', label: orderStatusLabel('claimed', lang) },
    { status: 'in_transit', label: pick('Dijemput', 'Picked up') },
    { status: 'completed', label: orderStatusLabel('completed', lang) },
  ];

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [pendingAction, setPendingAction] = useState<{
    order: OrderRow;
    next: 'in_transit' | 'completed' | 'cancelled';
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>(
    status && Object.hasOwn(STATUS_TONE, status) ? (status as OrderStatus) : 'all'
  );
  const [page, setPage] = useState(1);

  const { data, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!userId) throw new Error(pick('Silakan masuk.', 'Please sign in.'));
        let query = supabase
          .from('orders')
          .select(
            'id, status, claimed_at, completed_at, donation_id, donations!inner(id, food_name, category, quantity, unit, expiry_time, pickup_address, latitude, longitude, profiles!donations_provider_id_fkey(organization_name))',
            { count: 'exact' }
          )
          .eq('partner_id', userId)
          .order('claimed_at', { ascending: false })
          .order('id')
          .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
        const { data, error, count } = await query.abortSignal(signal);
        if (error) throw new Error(error.message);
        return { rows: (data ?? []) as unknown as OrderRow[], total: count ?? 0 };
      },
      [page, userId, statusFilter, pick]
    ),
    { rows: [] as OrderRow[], total: 0 }
  );

  const visibleOrders = (loading && !refreshing) || loadError ? [] : data.rows;
  const totalCount = data.total;

  const updateStatus = async (order: OrderRow, next: 'in_transit' | 'completed' | 'cancelled') => {
    if (updatingId) return;
    setUpdatingId(order.id);
    try {
      const { data, error } = await supabase.rpc('update_order_status', {
        p_order_id: order.id,
        p_new_status: next,
      });
      const result = data as { success: boolean; error?: string } | null;
      if (error) throw error;
      if (!result?.success) {
        throw new Error(result?.error ?? pick('Gagal memperbarui status', 'Failed to update status'));
      }

      await load();
      setPendingAction(null);
      if (next === 'completed') {
        hapticSuccess();
        setConfettiKey((k) => k + 1);
      }
      toast.show({
        title:
          next === 'cancelled'
            ? pick('Pesanan dibatalkan', 'Order cancelled')
            : next === 'completed'
              ? pick('Penyaluran selesai!', 'Delivery completed!')
              : pick('Status diperbarui', 'Status updated'),
        message:
          next === 'cancelled'
            ? pick(
                'Donasi kini kembali tersedia untuk mitra lain.',
                'The donation is now available to other partners again.'
              )
            : next === 'completed'
              ? pick(
                  'Terima kasih telah membantu menyelamatkan makanan hari ini!',
                  'Thank you for helping rescue food today!'
                )
              : pick(
                  `Pesanan sekarang berstatus ${getOrderStatusLabel(next).toLowerCase()}.`,
                  `Order status is now ${getOrderStatusLabel(next).toLowerCase()}.`
                ),
        tone: next === 'cancelled' ? 'info' : 'success',
      });
    } catch (error) {
      Alert.alert(
        pick('Gagal memperbarui pesanan', 'Failed to update order'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const filters = (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
        {(
          [
            ['all', pick('Semua', 'All')],
            ['pending', pick('Menunggu', 'Pending')],
            ['in_transit', pick('Dijemput', 'Picked up')],
            ['completed', orderStatusLabel('completed', lang)],
            ['cancelled', orderStatusLabel('cancelled', lang)],
          ] as const
        ).map(([value, label]) => {
          const selected = statusFilter === value;
          const dotColor = value === 'all' ? undefined : theme[STATUS_TONE[value].dot];
          return (
            <Pressable
              key={value}
              onPress={() => { setStatusFilter(value); setPage(1); }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.statusTab,
                {
                  backgroundColor: selected ? theme.primary : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              {dotColor ? (
                <View
                  style={[
                    styles.statusTabDot,
                    { backgroundColor: selected ? theme.primaryForeground : dotColor },
                  ]}
                />
              ) : null}
              <Text
                style={[
                  styles.statusTabLabel,
                  { color: selected ? theme.primaryForeground : theme.text },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!loading && !loadError && totalCount > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          {pick(
            `Menampilkan ${visibleOrders.length.toLocaleString(locale)} dari ${totalCount.toLocaleString(locale)} pesanan`,
            `Showing ${visibleOrders.length.toLocaleString(locale)} of ${totalCount.toLocaleString(locale)} orders`
          )}
        </Text>
      ) : null}

      {loading && !refreshing ? (
        <ListSkeleton />
      ) : loadError ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            {pick(
              'Pesanan gagal dimuat. Tarik layar untuk mencoba lagi.',
              'Failed to load orders. Pull down to try again.'
            )}
          </Text>
        </Card>
      ) : totalCount === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="bag-handle-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {statusFilter === 'all'
                ? pick('Belum ada pesanan', 'No orders yet')
                : pick('Tidak ada pesanan di tahap ini', 'No orders at this stage')}
            </Text>
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {statusFilter === 'all'
                ? pick(
                    'Klaim donasi dari menu Donasi tersedia, lalu pantau penjemputannya di sini.',
                    'Claim a donation from Available donations, then track your pickup here.'
                  )
                : pick(
                    'Coba pilih tab status lain untuk melihat pesanan Anda.',
                    'Try selecting another status tab to view your orders.'
                  )}
            </Text>
          </View>
        </Card>
      ) : visibleOrders.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            {pick(
              'Tidak ada pesanan di tahap ini pada halaman ini.',
              'No orders at this stage on this page.'
            )}
          </Text>
        </Card>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
    <Screen
      title={pick('Pesanan saya', 'My orders')}
      description={pick(
        'Pantau donasi yang Anda klaim dari penjemputan hingga penyaluran.',
        'Track your claimed donations from pickup to distribution.'
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />}
      list={{
        data: visibleOrders,
        renderItem: ({ item: order }) => {
          const donation = order.donations;
          const statusTone = STATUS_TONE[order.status];
          const busy = updatingId === order.id;
          const currentStep = orderSteps.findIndex((s) => s.status === order.status);

          return (
            <Card key={order.id} style={styles.orderCard}>
              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.headerCopy}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                    {donation?.food_name ?? pick('Donasi', 'Donation')}
                  </Text>
                  <View style={styles.providerRow}>
                    <Ionicons name="storefront-outline" size={13.5} color={theme.primary} />
                    <Text style={[styles.providerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation?.profiles?.organization_name ?? pick('Penyedia', 'Provider')}
                    </Text>
                  </View>
                </View>

                <View style={[styles.statusPill, { backgroundColor: theme[statusTone.bg] }]}>
                  <View style={[styles.statusPillDot, { backgroundColor: theme[statusTone.dot] }]} />
                  <Text style={[styles.statusPillText, { color: theme[statusTone.ink] }]}>
                    {getOrderStatusLabel(order.status)}
                  </Text>
                </View>
              </View>

              {/* Pills + Address */}
              {donation ? (
                <View style={styles.metaGroup}>
                  <View style={styles.pillsRow}>
                    <View style={[styles.infoPill, { backgroundColor: theme.secondary }]}>
                      <Text style={[styles.infoPillText, { color: theme.secondaryForeground }]}>
                        {categoryLabel(donation.category, lang)}
                      </Text>
                    </View>
                    <View style={[styles.infoPill, { backgroundColor: theme.muted }]}>
                      <Text style={[styles.infoPillText, { color: theme.text }]}>
                        {donation.quantity.toLocaleString(locale)} {unitLabel(donation.unit, lang)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.addressRow}>
                    <Ionicons name="location-outline" size={14} color={theme.textSecondary} />
                    <Text style={[styles.addressText, { color: theme.textSecondary }]}>
                      {donation.pickup_address}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Timestamps */}
              <View style={styles.timeRow}>
                <Text style={[styles.timeText, { color: theme.textSecondary }]}>
                  {pick(`Diklaim ${formatTime(order.claimed_at)}`, `Claimed ${formatTime(order.claimed_at)}`)}
                </Text>
                {order.completed_at ? (
                  <Text style={[styles.timeText, { color: theme.freshInk }]}>
                    {pick(`· Selesai ${formatTime(order.completed_at)}`, `· Completed ${formatTime(order.completed_at)}`)}
                  </Text>
                ) : null}
              </View>

              {/* Visual Stepper */}
              {order.status === 'cancelled' ? (
                <View style={[styles.cancelledBar, { backgroundColor: theme.urgentSoft }]}>
                  <Ionicons name="close-circle" size={16} color={theme.urgentInk} />
                  <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>
                    {pick('Pesanan dibatalkan', 'Order cancelled')}
                  </Text>
                </View>
              ) : (
                <View style={[styles.stepperBox, { backgroundColor: theme.muted }]}>
                  {orderSteps.map((step, i) => {
                    const reached = i <= currentStep;
                    return (
                      <View key={step.status} style={styles.stepItem}>
                        <View
                          style={[
                            styles.stepDot,
                            {
                              backgroundColor: reached ? theme.primary : theme.card,
                              borderColor: reached ? theme.primary : theme.border,
                            },
                          ]}
                        >
                          {reached ? (
                            <Ionicons name="checkmark" size={11} color={theme.primaryForeground} />
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.stepLabel,
                            { color: reached ? theme.text : theme.textSecondary },
                          ]}
                        >
                          {step.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {donation && ['pending', 'in_transit'].includes(order.status) ? (
                <Freshness expiry={donation.expiry_time} />
              ) : null}

              {donation?.latitude != null && donation.longitude != null ? (
                <PickupMap latitude={donation.latitude} longitude={donation.longitude} />
              ) : null}

              {/* Actions */}
              <View style={styles.actionsStack}>
                {(order.status === 'pending' || order.status === 'in_transit') ? (
                  <View style={styles.actionsRow}>
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        setPendingAction({
                          order,
                          next: order.status === 'pending' ? 'in_transit' : 'completed',
                        })
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: theme.primary, opacity: busy ? 0.6 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator color={theme.primaryForeground} size="small" />
                      ) : (
                        <>
                          <Ionicons
                            name={order.status === 'pending' ? 'navigate-outline' : 'checkmark-done-outline'}
                            size={17}
                            color={theme.primaryForeground}
                          />
                          <Text style={[styles.btnLabel, { color: theme.primaryForeground }]}>
                            {order.status === 'pending'
                              ? pick('Mulai penjemputan', 'Start pickup')
                              : pick('Tandai selesai', 'Mark completed')}
                          </Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      disabled={busy}
                      onPress={() => setPendingAction({ order, next: 'cancelled' })}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.dangerBtn,
                        { backgroundColor: theme.destructiveSoft, opacity: busy ? 0.5 : pressed ? 0.8 : 1 },
                      ]}
                    >
                      <Ionicons name="close-circle-outline" size={17} color={theme.destructiveInk} />
                      <Text style={[styles.btnLabel, { color: theme.destructiveInk }]}>
                        {pick('Batalkan', 'Cancel')}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/partner/donation/[id]', params: { id: order.donation_id } })
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.detailBtn,
                    { borderColor: theme.border, backgroundColor: theme.muted, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Ionicons name="document-text-outline" size={16} color={theme.primary} />
                  <Text style={[styles.detailBtnText, { color: theme.primary }]}>
                    {pick('Lihat detail donasi & ulasan', 'View donation details & reviews')}
                  </Text>
                </Pressable>
              </View>
            </Card>
          );
        },
        ListFooterComponent: (!loading || refreshing) && !loadError
          ? <Pagination page={page} size={PAGE_SIZE} total={totalCount} onChange={setPage} />
          : undefined,
      }}
    >
      {filters}

      <ConfirmSheet
        visible={pendingAction !== null}
        tone={
          pendingAction?.next === 'cancelled'
            ? 'danger'
            : pendingAction?.next === 'completed'
              ? 'success'
              : 'primary'
        }
        icon={
          pendingAction?.next === 'cancelled'
            ? 'warning-outline'
            : pendingAction?.next === 'completed'
              ? 'checkmark-done-outline'
              : 'navigate-outline'
        }
        title={
          pendingAction?.next === 'cancelled'
            ? pick('Batalkan pesanan ini?', 'Cancel this order?')
            : pendingAction?.next === 'completed'
              ? pick('Tandai pesanan selesai?', 'Mark order as completed?')
              : pick('Mulai penjemputan?', 'Start pickup?')
        }
        subtitle={
          pendingAction?.order.donations
            ? `${pendingAction.order.donations.food_name} · ${pendingAction.order.donations.quantity.toLocaleString(locale)} ${unitLabel(pendingAction.order.donations.unit, lang)}`
            : undefined
        }
        bullets={
          pendingAction?.next === 'cancelled'
            ? [
                {
                  icon: 'close-circle',
                  text: pick(
                    'Anda tidak bisa melanjutkan klaim pesanan ini setelah dibatalkan.',
                    'You cannot resume this claim once it is cancelled.'
                  ),
                },
                {
                  icon: 'people',
                  text: pick(
                    'Donasi akan kembali tersedia dan bisa langsung diambil oleh mitra lain.',
                    'The donation will become available again and can be claimed by other partners right away.'
                  ),
                },
              ]
            : pendingAction?.next === 'completed'
              ? [
                  {
                    icon: 'checkmark-circle',
                    text: pick(
                      'Pastikan makanan sudah selesai diambil dan disalurkan ke penerima.',
                      'Make sure the food has been picked up and distributed to recipients.'
                    ),
                  },
                  {
                    icon: 'lock-closed',
                    text: pick(
                      'Status pesanan tidak bisa diubah lagi setelah ditandai selesai.',
                      'Order status cannot be changed after it is marked completed.'
                    ),
                  },
                ]
              : [
                  {
                    icon: 'navigate',
                    text: pick(
                      'Pastikan Anda sedang menuju lokasi atau mengambil makanan dari penyedia.',
                      'Make sure you are heading to the location or picking up the food from the provider.'
                    ),
                  },
                  {
                    icon: 'time',
                    text: pick(
                      'Penyedia akan melihat status pesanan berubah menjadi Sedang dijemput.',
                      'The provider will see the order status change to Picking up.'
                    ),
                  },
                ]
        }
        confirmLabel={
          pendingAction?.next === 'cancelled'
            ? pick('Ya, batalkan pesanan', 'Yes, cancel order')
            : pendingAction?.next === 'completed'
              ? pick('Ya, tandai selesai', 'Yes, mark completed')
              : pick('Ya, mulai penjemputan', 'Yes, start pickup')
        }
        cancelLabel={
          pendingAction?.next === 'cancelled'
            ? pick('Kembali, jangan batalkan', 'Go back, keep order')
            : pick('Batal', 'Cancel')
        }
        loading={updatingId !== null}
        onConfirm={() => {
          if (pendingAction) void updateStatus(pendingAction.order, pendingAction.next);
        }}
        onClose={() => setPendingAction(null)}
      />
    </Screen>
    <ConfettiBurst burstKey={confettiKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusTabDot: { width: 7, height: 7, borderRadius: 4 },
  statusTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  resultMeta: { fontFamily: jakartaFont('semibold'), fontSize: 12.5, marginBottom: -4 },

  orderCard: { padding: 15, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  headerCopy: { flex: 1, gap: 4 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16.5, letterSpacing: -0.3 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  providerText: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 12.5 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  statusPillDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },

  metaGroup: { gap: 6 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  infoPill: { paddingHorizontal: 8.5, paddingVertical: 3.5, borderRadius: 999 },
  infoPillText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  addressText: { flex: 1, fontFamily, fontSize: 13, lineHeight: 18 },

  timeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  timeText: { fontFamily, fontSize: 12 },

  cancelledBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
  },
  cancelledText: { fontFamily: jakartaFont('bold'), fontSize: 13 },

  stepperBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  stepItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontFamily: jakartaFont('bold'), fontSize: 12 },

  actionsStack: { gap: 8 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  dangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 10,
  },
  btnLabel: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  detailBtnText: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});

const PAGE_SIZE = 10;
