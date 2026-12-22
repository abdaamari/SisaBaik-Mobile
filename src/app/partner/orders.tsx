import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ConfettiBurst } from '@/components/confetti-burst';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Freshness } from '@/components/freshness';
import { HorizontalScrollRow } from '@/components/horizontal-scroll-bar';
import { ImpactShareSheet, type ImpactShareData } from '@/components/impact-share-sheet';
import { Pagination } from '@/components/pagination';
import { Card, Screen } from '@/components/screen';
import { OrderListSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { categoryLabel, orderStatusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { hapticError, hapticSuccess } from '@/lib/haptics';
import { cancelPickupReminder } from '@/lib/pickup-reminders';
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
    image_url: string | null;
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
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const [celebration, setCelebration] = useState<{
    foodName: string;
    portions: number;
    unitText: string;
    co2Label: string;
  } | null>(null);
  const [shareData, setShareData] = useState<ImpactShareData | null>(null);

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
  const [chatId, setChatId] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [pickupCodeInput, setPickupCodeInput] = useState('');
  const [pickupCodeError, setPickupCodeError] = useState<string | null>(null);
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
            'id, status, claimed_at, completed_at, donation_id, donations!inner(id, food_name, category, quantity, unit, expiry_time, pickup_address, image_url, latitude, longitude, profiles!donations_provider_id_fkey(organization_name))',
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

  const updateStatus = async (
    order: OrderRow,
    next: 'in_transit' | 'completed' | 'cancelled',
    code?: string
  ) => {
    if (updatingId) return;
    setUpdatingId(order.id);
    setPickupCodeError(null);
    try {
      const rpcResult =
        next === 'completed'
          ? await supabase.rpc('complete_order_with_code', {
              p_order_id: order.id,
              p_pickup_code: (code ?? '').trim(),
            } as never)
          : await supabase.rpc('update_order_status', {
              p_order_id: order.id,
              p_new_status: next,
            });
      const result = rpcResult.data as { success: boolean; error?: string } | null;
      if (rpcResult.error) throw rpcResult.error;
      if (!result?.success) {
        const message =
          result?.error ?? pick('Gagal memperbarui status', 'Failed to update status');
        if (next === 'completed') {
          hapticError();
          setPickupCodeError(message);
          return;
        }
        throw new Error(message);
      }

      if (next === 'completed' || next === 'cancelled') {
        void cancelPickupReminder(order.id);
      }
      await load();
      setPendingAction(null);
      setPickupCodeInput('');
      setPickupCodeError(null);
      if (next === 'completed') {
        hapticSuccess();
        setConfettiKey((k) => k + 1);
        const portions = order.donations?.quantity ?? 0;
        const co2Kg = portions * 1.1;
        setCelebration({
          foodName: order.donations?.food_name ?? pick('Donasi makanan', 'Food donation'),
          portions,
          unitText: order.donations ? unitLabel(order.donations.unit, lang) : pick('porsi', 'portions'),
          co2Label: co2Kg >= 100 ? `${Math.round(co2Kg)} kg` : `${co2Kg.toFixed(1)} kg`,
        });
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
                  'Kode terverifikasi! Terima kasih telah membantu menyelamatkan makanan hari ini.',
                  'Code verified! Thank you for helping rescue food today.'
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

  const openChat = async (donationId: string) => {
    if (chatId) return;
    setChatId(donationId);
    try {
      const { data, error } = await supabase.rpc('get_or_create_donation_chat', {
        p_donation_id: donationId,
      } as never);
      if (error) throw error;
      router.push({ pathname: '/partner/messages', params: { thread: String(data) } });
    } catch (error) {
      Alert.alert(
        pick('Chat belum bisa dibuka', 'Unable to open chat'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setChatId(null);
    }
  };

  const filters = (
    <>
      <HorizontalScrollRow
        style={styles.statusBleed}
        contentContainerStyle={styles.statusRow}
      >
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
            <SpringPressable
              key={value}
              onPress={() => { setStatusFilter(value); setPage(1); }}
              scaleTo={0.93}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.statusTab,
                {
                  backgroundColor: selected ? theme.primary : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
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
            </SpringPressable>
          );
        })}
      </HorizontalScrollRow>

      {loading && !refreshing ? (
        <OrderListSkeleton />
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
            {statusFilter === 'all' ? (
              <SpringPressable
                onPress={() => router.push('/partner/donations')}
                scaleTo={0.95}
                haptic="impact"
                style={[styles.emptyCta, { backgroundColor: theme.primary }]}
              >
                <Ionicons name="compass-outline" size={16} color={theme.primaryForeground} />
                <Text style={[styles.emptyCtaText, { color: theme.primaryForeground }]}>
                  {pick('Jelajahi donasi', 'Browse donations')}
                </Text>
              </SpringPressable>
            ) : null}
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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />}
      list={{
        data: visibleOrders,
        renderItem: ({ item: order }) => {
          const donation = order.donations;
          const statusTone = STATUS_TONE[order.status];
          const busy = updatingId === order.id;
          const isActive = order.status === 'pending' || order.status === 'in_transit';
          const currentStep = orderSteps.findIndex((s) => s.status === order.status);
          const openDetail = () =>
            router.push({ pathname: '/partner/donation/[id]', params: { id: order.donation_id } });

          return (
            <Card key={order.id} style={styles.orderCard}>
              {/* Tappable Visual Header with Food Thumbnail */}
              <SpringPressable
                onPress={openDetail}
                scaleTo={0.985}
                accessibilityRole="button"
                accessibilityLabel={donation?.food_name ?? pick('Detail pesanan', 'Order details')}
                style={styles.topRow}
              >
                {donation?.image_url ? (
                  <Image
                    source={donation.image_url}
                    cachePolicy="memory-disk"
                    contentFit="cover"
                    style={styles.thumb}
                  />
                ) : (
                  <View style={[styles.thumbPlaceholder, { backgroundColor: theme.secondary }]}>
                    <Ionicons name="restaurant-outline" size={24} color={theme.primary} />
                  </View>
                )}

                <View style={styles.topCopy}>
                  <View style={styles.titleLine}>
                    <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                      {donation?.food_name ?? pick('Donasi', 'Donation')}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: theme[statusTone.bg] }]}>
                      <View style={[styles.statusPillDot, { backgroundColor: theme[statusTone.dot] }]} />
                      <Text style={[styles.statusPillText, { color: theme[statusTone.ink] }]}>
                        {getOrderStatusLabel(order.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.providerRow}>
                    <Ionicons name="storefront-outline" size={13} color={theme.primary} />
                    <Text style={[styles.providerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation?.profiles?.organization_name ?? pick('Penyedia', 'Provider')}
                    </Text>
                  </View>

                  {donation ? (
                    <Text style={[styles.metaCompact, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation.quantity.toLocaleString(locale)} {unitLabel(donation.unit, lang)} ·{' '}
                      {categoryLabel(donation.category, lang)} · {formatTime(order.claimed_at)}
                    </Text>
                  ) : null}
                </View>
              </SpringPressable>

              {/* Connected Progress Stepper */}
              {order.status === 'cancelled' ? (
                <View style={[styles.cancelledBar, { backgroundColor: theme.urgentSoft }]}>
                  <Ionicons name="close-circle" size={15} color={theme.urgentInk} />
                  <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>
                    {pick('Pesanan dibatalkan', 'Order cancelled')}
                  </Text>
                </View>
              ) : (
                <View style={[styles.stepperBox, { backgroundColor: theme.muted }]}>
                  {orderSteps.map((step, i) => {
                    const reached = i <= currentStep;
                    const lineDone = i < currentStep;
                    return (
                      <View key={step.status} style={styles.stepCol}>
                        <View style={styles.stepTrackRow}>
                          {i > 0 ? (
                            <View
                              style={[
                                styles.stepLine,
                                { backgroundColor: reached ? theme.primary : theme.border },
                              ]}
                            />
                          ) : (
                            <View style={styles.stepLineSpacer} />
                          )}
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
                          {i < orderSteps.length - 1 ? (
                            <View
                              style={[
                                styles.stepLine,
                                { backgroundColor: lineDone ? theme.primary : theme.border },
                              ]}
                            />
                          ) : (
                            <View style={styles.stepLineSpacer} />
                          )}
                        </View>
                        <Text
                          numberOfLines={1}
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

              {/* Active Pickup Info: Address + Quick Directions + Freshness */}
              {donation && isActive ? (
                <View style={styles.pickupInfo}>
                  <View style={styles.addressRow}>
                    <Ionicons name="location-outline" size={14} color={theme.primary} style={{ marginTop: 2 }} />
                    <Text style={[styles.addressText, { color: theme.textSecondary }]} numberOfLines={2}>
                      {donation.pickup_address}
                    </Text>
                    {donation.latitude != null && donation.longitude != null ? (
                      <SpringPressable
                        scaleTo={0.92}
                        accessibilityRole="link"
                        accessibilityLabel={pick('Buka rute di Maps', 'Open directions in Maps')}
                        onPress={() => {
                          const lat = donation.latitude!;
                          const lng = donation.longitude!;
                          const url =
                            Platform.OS === 'ios'
                              ? `http://maps.apple.com/?daddr=${lat},${lng}`
                              : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
                          void Linking.openURL(url);
                        }}
                        style={[styles.mapChip, { backgroundColor: theme.secondary }]}
                      >
                        <Ionicons name="navigate" size={12} color={theme.primary} />
                        <Text style={[styles.mapChipText, { color: theme.primary }]}>
                          {pick('Rute', 'Maps')}
                        </Text>
                      </SpringPressable>
                    ) : null}
                  </View>
                  <Freshness expiry={donation.expiry_time} />
                </View>
              ) : null}

              {/* Completed timestamp */}
              {order.completed_at ? (
                <View style={styles.completedMeta}>
                  <Ionicons name="checkmark-circle" size={14} color={theme.freshInk} />
                  <Text style={[styles.completedText, { color: theme.freshInk }]}>
                    {pick(`Selesai disalurkan ${formatTime(order.completed_at)}`, `Delivered ${formatTime(order.completed_at)}`)}
                  </Text>
                </View>
              ) : null}

              {/* Contextual Actions */}
              {isActive ? (
                <View style={styles.actionsStack}>
                  <View style={styles.actionsRow}>
                    <SpringPressable
                      disabled={busy}
                      scaleTo={0.96}
                      haptic="impact"
                      onPress={() => {
                        setPickupCodeInput('');
                        setPickupCodeError(null);
                        setPendingAction({
                          order,
                          next: order.status === 'pending' ? 'in_transit' : 'completed',
                        });
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator color={theme.primaryForeground} size="small" />
                      ) : (
                        <>
                          <Ionicons
                            name={order.status === 'pending' ? 'navigate-outline' : 'checkmark-done-outline'}
                            size={16}
                            color={theme.primaryForeground}
                          />
                          <Text style={[styles.btnLabel, { color: theme.primaryForeground }]}>
                            {order.status === 'pending'
                              ? pick('Mulai jemput', 'Start pickup')
                              : pick('Tandai selesai', 'Mark completed')}
                          </Text>
                        </>
                      )}
                    </SpringPressable>

                    <SpringPressable
                      disabled={busy || chatId === order.donation_id}
                      scaleTo={0.94}
                      onPress={() => void openChat(order.donation_id)}
                      accessibilityRole="button"
                      accessibilityLabel={pick('Chat penyedia', 'Chat provider')}
                      style={[
                        styles.chatIconBtn,
                        {
                          backgroundColor: theme.secondary,
                          opacity: busy || chatId === order.donation_id ? 0.5 : 1,
                        },
                      ]}
                    >
                      {chatId === order.donation_id ? (
                        <ActivityIndicator color={theme.primary} size="small" />
                      ) : (
                        <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.primary} />
                      )}
                    </SpringPressable>

                    <SpringPressable
                      disabled={busy}
                      scaleTo={0.96}
                      onPress={() => setPendingAction({ order, next: 'cancelled' })}
                      accessibilityRole="button"
                      style={[
                        styles.dangerBtn,
                        { backgroundColor: theme.destructiveSoft, opacity: busy ? 0.5 : 1 },
                      ]}
                    >
                      <Ionicons name="close-circle-outline" size={16} color={theme.destructiveInk} />
                      <Text style={[styles.btnLabel, { color: theme.destructiveInk }]}>
                        {pick('Batal', 'Cancel')}
                      </Text>
                    </SpringPressable>
                  </View>
                </View>
              ) : order.status === 'completed' ? (
                <View style={styles.actionsRow}>
                  <SpringPressable
                    onPress={openDetail}
                    scaleTo={0.97}
                    accessibilityRole="button"
                    style={[styles.reviewBtn, { flex: 1, backgroundColor: theme.secondary }]}
                  >
                    <Ionicons name="star-outline" size={15} color={theme.primary} />
                    <Text style={[styles.reviewBtnText, { color: theme.primary }]}>
                      {pick('Detail & ulasan', 'Details & review')}
                    </Text>
                  </SpringPressable>
                  <SpringPressable
                    disabled={chatId === order.donation_id}
                    scaleTo={0.95}
                    onPress={() => void openChat(order.donation_id)}
                    accessibilityRole="button"
                    style={[
                      styles.reviewBtn,
                      {
                        backgroundColor: theme.muted,
                        opacity: chatId === order.donation_id ? 0.5 : 1,
                      },
                    ]}
                  >
                    {chatId === order.donation_id ? (
                      <ActivityIndicator color={theme.primary} size="small" />
                    ) : (
                      <>
                        <Ionicons name="chatbubble-ellipses-outline" size={15} color={theme.primary} />
                        <Text style={[styles.reviewBtnText, { color: theme.primary }]}>
                          {pick('Chat', 'Chat')}
                        </Text>
                      </>
                    )}
                  </SpringPressable>
                </View>
              ) : null}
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
                    icon: 'key-outline',
                    text: pick(
                      'Minta kode serah-terima 4 digit dari penyedia makanan di lokasi penjemputan.',
                      'Ask the food provider for the 4-digit handover code at pickup.'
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
        confirmDisabled={
          pendingAction?.next === 'completed' && pickupCodeInput.trim().length !== 4
        }
        loading={updatingId !== null}
        onConfirm={() => {
          if (pendingAction) {
            void updateStatus(
              pendingAction.order,
              pendingAction.next,
              pendingAction.next === 'completed' ? pickupCodeInput : undefined
            );
          }
        }}
        onClose={() => {
          setPendingAction(null);
          setPickupCodeInput('');
          setPickupCodeError(null);
        }}
      >
        {pendingAction?.next === 'completed' ? (
          <View style={styles.codeInputBlock}>
            <Text style={[styles.codeInputLabel, { color: theme.text }]}>
              {pick('Masukkan kode 4 digit dari penyedia', 'Enter 4-digit code from provider')}
            </Text>
            <TextInput
              value={pickupCodeInput}
              onChangeText={(text) => {
                const digits = text.replace(/[^0-9]/g, '').slice(0, 4);
                setPickupCodeInput(digits);
                if (pickupCodeError) setPickupCodeError(null);
              }}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="••••"
              placeholderTextColor={theme.textSecondary}
              textAlign="center"
              accessibilityLabel={pick('Kode serah-terima 4 digit', '4-digit handover code')}
              style={[
                styles.codeInput,
                {
                  color: theme.text,
                  backgroundColor: theme.muted,
                  borderColor: pickupCodeError
                    ? theme.destructive
                    : pickupCodeInput.length === 4
                      ? theme.fresh
                      : theme.border,
                },
              ]}
            />
            {pickupCodeError ? (
              <View style={styles.codeErrorRow}>
                <Ionicons name="alert-circle" size={14} color={theme.destructiveInk} />
                <Text style={[styles.codeErrorText, { color: theme.destructiveInk }]}>
                  {pickupCodeError}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </ConfirmSheet>
    </Screen>

    {/* Handover Celebration Modal with 1-Tap Share Impact Card */}
    <Modal
      visible={celebration !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setCelebration(null)}
    >
      <View style={styles.celebrateBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setCelebration(null)}
          accessibilityLabel={pick('Tutup selebrasi', 'Close celebration')}
        />
        {celebration ? (
          <View style={[styles.celebrateCard, { backgroundColor: theme.card }]}>
            <View style={[styles.celebrateIconWrap, { backgroundColor: theme.freshSoft }]}>
              <Ionicons name="checkmark-circle" size={44} color={theme.fresh} />
            </View>
            <Text style={[styles.celebrateTitle, { color: theme.text }]}>
              {pick('Penyaluran Selesai!', 'Delivery Completed!')}
            </Text>
            <Text style={[styles.celebrateSub, { color: theme.textSecondary }]}>
              {pick(
                `Terima kasih telah menyelamatkan "${celebration.foodName}" hari ini.`,
                `Thank you for rescuing "${celebration.foodName}" today.`
              )}
            </Text>

            <View style={styles.celebrateMetrics}>
              <View style={[styles.celebrateTile, { backgroundColor: theme.freshSoft }]}>
                <Text style={[styles.celebrateVal, { color: theme.freshInk }]}>
                  +{celebration.portions}
                </Text>
                <Text style={[styles.celebrateLbl, { color: theme.freshInk }]}>
                  {celebration.unitText}
                </Text>
              </View>
              <View style={[styles.celebrateTile, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.celebrateVal, { color: theme.primary }]}>
                  {celebration.co2Label}
                </Text>
                <Text style={[styles.celebrateLbl, { color: theme.secondaryForeground }]}>
                  {pick('CO₂ dicegah', 'CO₂ prevented')}
                </Text>
              </View>
            </View>

            <View style={styles.celebrateActions}>
              <SpringPressable
                onPress={() => {
                  const current = celebration;
                  setCelebration(null);
                  setShareData({
                    organizationName:
                      profile?.organization_name || profile?.full_name || 'Mitra SisaBaik',
                    role: 'partner',
                    portions: current.portions,
                    completedCount: 1,
                  });
                }}
                scaleTo={0.97}
                style={[styles.celebratePrimaryBtn, { backgroundColor: theme.primary }]}
              >
                <Ionicons name="share-social" size={17} color={theme.primaryForeground} />
                <Text style={[styles.celebratePrimaryText, { color: theme.primaryForeground }]}>
                  {pick('Bagikan Kartu Dampak', 'Share Impact Card')}
                </Text>
              </SpringPressable>

              <SpringPressable
                onPress={() => setCelebration(null)}
                scaleTo={0.96}
                style={[styles.celebrateSecondaryBtn, { backgroundColor: theme.muted }]}
              >
                <Text style={[styles.celebrateSecondaryText, { color: theme.text }]}>
                  {pick('Tutup', 'Done')}
                </Text>
              </SpringPressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>

    <ImpactShareSheet
      visible={shareData !== null}
      data={shareData}
      onClose={() => setShareData(null)}
    />

    <ConfettiBurst burstKey={confettiKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  statusBleed: { marginHorizontal: -20 },
  statusRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusTabDot: { width: 7, height: 7, borderRadius: 4 },
  statusTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  orderCard: { padding: 14, gap: 11 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: 15 },
  thumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCopy: { flex: 1, minWidth: 0, gap: 3.5 },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontFamily: jakartaFont('extrabold'), fontSize: 15.5, letterSpacing: -0.3 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  providerText: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 12.5 },
  metaCompact: { fontFamily, fontSize: 12 },

  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusPillDot: { width: 5.5, height: 5.5, borderRadius: 3 },
  statusPillText: { fontFamily: jakartaFont('bold'), fontSize: 11 },

  cancelledBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  cancelledText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  stepperBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 14,
  },
  stepCol: { flex: 1, alignItems: 'center', gap: 5 },
  stepTrackRow: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  stepLine: { flex: 1, height: 2, borderRadius: 1 },
  stepLineSpacer: { flex: 1 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontFamily: jakartaFont('bold'), fontSize: 11, textAlign: 'center' },

  pickupInfo: { gap: 8 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addressText: { flex: 1, fontFamily, fontSize: 12.5, lineHeight: 18 },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  mapChipText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },

  completedMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  completedText: { fontFamily: jakartaFont('semibold'), fontSize: 12 },

  actionsStack: { gap: 8 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  chatIconBtn: {
    width: 44,
    minHeight: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtn: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 42,
    borderRadius: 13,
    paddingHorizontal: 10,
  },
  btnLabel: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  reviewBtnText: { fontFamily: jakartaFont('bold'), fontSize: 13 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
  emptyCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  emptyCtaText: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },

  codeInputBlock: { gap: 8 },
  codeInputLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
    textAlign: 'center',
  },
  codeInput: {
    height: 56,
    borderRadius: 15,
    borderWidth: 1.5,
    fontFamily: jakartaFont('extrabold'),
    fontSize: 28,
    letterSpacing: 14,
    paddingHorizontal: 16,
  },
  codeErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  codeErrorText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
    textAlign: 'center',
  },
  celebrateBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 12, 28, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  celebrateCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0A1633',
        shadowOpacity: 0.24,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 10,
      },
      default: {
        boxShadow: '0 12px 30px rgba(10, 22, 51, 0.24)',
      },
    }),
  },
  celebrateIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  celebrateTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 21,
    letterSpacing: -0.45,
    textAlign: 'center',
  },
  celebrateSub: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  celebrateMetrics: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  celebrateTile: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 2,
  },
  celebrateVal: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 22,
    letterSpacing: -0.5,
  },
  celebrateLbl: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  celebrateActions: {
    width: '100%',
    gap: 8,
    marginTop: 6,
  },
  celebratePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 15,
    paddingHorizontal: 16,
  },
  celebratePrimaryText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14.5,
  },
  celebrateSecondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  celebrateSecondaryText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
});

const PAGE_SIZE = 10;
