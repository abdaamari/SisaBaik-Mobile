import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { ExpiryPicker } from '@/components/expiry-picker';
import { Chip, PrimaryButton as Action, TextField } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { HeroCard, HeroGlassStrip } from '@/components/hero-card';
import { HorizontalScrollRow } from '@/components/horizontal-scroll-bar';
import { PhotoLightbox } from '@/components/photo-lightbox';
import { PickupMap } from '@/components/pickup-map';
import { Reviews } from '@/components/reviews';
import { Card, Screen } from '@/components/screen';
import { DonationDetailSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  DONATION_CATEGORIES,
  DONATION_UNITS,
  type DonationStatus,
} from '@/lib/donations';
import { categoryLabel, statusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type Donation = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  status: DonationStatus;
  expiry_time: string;
  pickup_address: string;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string | null;
};

type ActivePickupCode = {
  order_id: string;
  status: 'pending' | 'in_transit';
  pickup_code: string;
  partner_name: string | null;
};

type DonationDetailPayload = {
  donation: Donation;
  pickup: ActivePickupCode | null;
};
const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  available: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  claimed: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  delivered: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function ProviderDonationDetail() {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [expiryDetailOpen, setExpiryDetailOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<string>(DONATION_CATEGORIES[0]);
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState<string>(DONATION_UNITS[0]);
  const [editAddress, setEditAddress] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editExpiry, setEditExpiry] = useState<Date>(() => new Date());
  const refreshReviews = useRef<() => Promise<void>>(null);

  const { dateTimeFormat, shortDateFormat, timeFormat, fullDateFormat } = useMemo(
    () => ({
      dateTimeFormat: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      shortDateFormat: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
      }),
      timeFormat: new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
      }),
      fullDateFormat: new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    }),
    [locale]
  );

  const formatDateTime = (value: string) => dateTimeFormat.format(new Date(value));
  const formatShortExpiry = (value: string) => {
    const d = new Date(value);
    return `${shortDateFormat.format(d)} · ${timeFormat.format(d)}`;
  };

  const { data: detail, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const userId = session?.user.id;
        if (!userId || !id) return null;
        const { data, error } = await supabase
          .from('donations')
          .select(
            'id, food_name, category, quantity, unit, status, expiry_time, pickup_address, latitude, longitude, description, image_url, created_at, updated_at'
          )
          .eq('id', id)
          .eq('provider_id', userId)
          .abortSignal(signal)
          .single();
        if (error) throw new Error(error.message);
        const row = data as Donation;
        let pickup: ActivePickupCode | null = null;
        if (row.status === 'claimed') {
          const { data: codeData } = await supabase.rpc(
            'get_donation_pickup_code',
            { p_donation_id: row.id } as never
          );
          const parsed = codeData as {
            success?: boolean;
            has_active_order?: boolean;
            order_id?: string;
            status?: 'pending' | 'in_transit';
            pickup_code?: string;
            partner_name?: string | null;
          } | null;
          if (parsed?.success && parsed.has_active_order && parsed.pickup_code && parsed.order_id && parsed.status) {
            pickup = {
              order_id: parsed.order_id,
              status: parsed.status,
              pickup_code: parsed.pickup_code,
              partner_name: parsed.partner_name ?? null,
            };
          }
        }
        return { donation: row, pickup } as DonationDetailPayload;
      },
      [id, session?.user.id]
    ),
    null as DonationDetailPayload | null
  );
  const donation = detail?.donation ?? null;
  const activePickup = detail?.pickup ?? null;

  const cancel = async () => {
    if (!donation || cancelling || donation.status !== 'available') return;
    setCancelling(true);
    try {
      const { data, error } = await supabase.rpc('cancel_donation', { p_donation_id: donation.id } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result?.success === false) {
        throw new Error(result.error ?? pick('Gagal membatalkan donasi', 'Failed to cancel donation'));
      }
      setConfirmingCancel(false);
      await load();
      toast.show({
        title: pick('Donasi dibatalkan', 'Donation cancelled'),
        message: pick('Donasi tidak lagi tersedia untuk mitra.', 'This donation is no longer available to partners.'),
        tone: 'info',
      });
    } catch (error) {
      Alert.alert(
        pick('Gagal membatalkan donasi', 'Failed to cancel donation'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setCancelling(false);
    }
  };

  const startEditing = () => {
    if (!donation || donation.status !== 'available') return;
    setEditName(donation.food_name);
    setEditCategory(donation.category);
    setEditQty(String(donation.quantity));
    setEditUnit(donation.unit);
    setEditAddress(donation.pickup_address);
    setEditDescription(donation.description ?? '');
    setEditExpiry(new Date(donation.expiry_time));
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!donation || !session?.user.id || savingEdit) return;
    const amount = Number(editQty);
    if (
      editName.trim().length < 2 ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      editAddress.trim().length < 5
    ) {
      Alert.alert(
        pick('Data belum lengkap', 'Incomplete details'),
        pick(
          'Isi nama makanan (minimal 2 karakter), jumlah (> 0), dan alamat pengambilan (minimal 5 karakter).',
          'Enter food name (at least 2 characters), quantity (> 0), and pickup address (at least 5 characters).'
        )
      );
      return;
    }
    if (!Number.isFinite(editExpiry.getTime()) || editExpiry.getTime() <= Date.now()) {
      Alert.alert(
        pick('Waktu tidak valid', 'Invalid time'),
        pick('Pilih batas waktu layak konsumsi di masa mendatang.', 'Choose a future best-before time.')
      );
      return;
    }

    setSavingEdit(true);
    try {
      const { error } = await supabase
        .from('donations')
        .update({
          food_name: editName.trim(),
          category: editCategory,
          quantity: amount,
          unit: editUnit,
          pickup_address: editAddress.trim(),
          description: editDescription.trim() || null,
          expiry_time: editExpiry.toISOString(),
        })
        .eq('id', donation.id)
        .eq('provider_id', session.user.id)
        .eq('status', 'available')
        .select('id')
        .single();
      if (error) throw error;
      setEditing(false);
      await load();
      toast.show({
        title: pick('Donasi diperbarui', 'Donation updated'),
        message: pick('Perubahan langsung terlihat oleh mitra.', 'Changes are immediately visible to partners.'),
      });
    } catch (error) {
      Alert.alert(
        pick('Gagal menyimpan perubahan', 'Failed to save changes'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const openChat = async () => {
    if (!donation) return;
    const order = await supabase
      .from('orders')
      .select('partner_id')
      .eq('donation_id', donation.id)
      .in('status', ['pending', 'in_transit', 'completed'])
      .order('claimed_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (order.error || !order.data) {
      Alert.alert(
        pick('Chat belum tersedia', 'Chat unavailable'),
        order.error?.message ?? pick('Belum ada mitra yang mengklaim donasi ini.', 'No partner has claimed this donation yet.')
      );
      return;
    }
    const { data, error } = await supabase
      .from('chat_threads')
      .select('id')
      .eq('kind', 'donation')
      .eq('provider_id', session!.user.id)
      .eq('partner_id', order.data.partner_id)
      .order('last_message_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) {
      Alert.alert(
        pick('Chat belum tersedia', 'Chat unavailable'),
        error?.message ?? pick('Mitra belum memulai percakapan.', 'The partner has not started a conversation yet.')
      );
      return;
    }
    router.push({ pathname: '/provider/messages', params: { thread: data.id } });
  };

  if (loading && !refreshing) {
    return (
      <Screen back title={pick('Detail donasi', 'Donation details')}>
        <DonationDetailSkeleton />
      </Screen>
    );
  }
  if (loadError) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={[styles.body, { color: theme.urgentInk }]}>
            {loadError}
          </Text>
          <Action label={pick('Coba lagi', 'Try again')} onPress={load} />
          <Action label={pick('Kembali', 'Back')} onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  if (!donation) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {pick(
              'Donasi tidak ditemukan atau bukan milik akun Anda.',
              'Donation not found or does not belong to your account.'
            )}
          </Text>
          <Action label={pick('Kembali ke daftar', 'Back to list')} onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  if (editing) {
    return (
      <Screen
        back
        title={pick('Edit donasi', 'Edit donation')}
        description={pick(
          'Perbarui detail donasi yang masih berstatus Tersedia.',
          'Update details for a donation that is still Available.'
        )}
      >
        <SpringPressable
          onPress={() => setEditing(false)}
          scaleTo={0.96}
          accessibilityRole="button"
          style={[
            styles.outlineAction,
            { borderColor: theme.border, backgroundColor: theme.card },
          ]}
        >
          <Ionicons name="arrow-back" size={17} color={theme.text} />
          <Text style={[styles.outlineActionText, { color: theme.text }]}>
            {pick('Batal mengedit', 'Cancel editing')}
          </Text>
        </SpringPressable>

        <Card style={styles.editCard}>
          <TextField
            label={pick('Nama makanan', 'Food name')}
            value={editName}
            onChangeText={setEditName}
            placeholder={pick('Contoh: Nasi rames', 'e.g. Mixed rice box')}
          />

          <View style={styles.editField}>
            <Text style={[styles.editLabel, { color: theme.text }]}>{pick('Kategori', 'Category')}</Text>
            <HorizontalScrollRow contentContainerStyle={styles.editChips}>
              {DONATION_CATEGORIES.map((option) => (
                <Chip
                  key={option}
                  label={categoryLabel(option, lang)}
                  selected={editCategory === option}
                  onPress={() => setEditCategory(option)}
                />
              ))}
            </HorizontalScrollRow>
          </View>

          <TextField
            label={pick('Jumlah', 'Quantity')}
            value={editQty}
            onChangeText={setEditQty}
            keyboardType="number-pad"
            placeholder="0"
          />

          <View style={styles.editField}>
            <Text style={[styles.editLabel, { color: theme.text }]}>{pick('Satuan', 'Unit')}</Text>
            <View style={styles.editChips}>
              {DONATION_UNITS.map((value) => (
                <Chip
                  key={value}
                  label={unitLabel(value, lang)}
                  selected={editUnit === value}
                  onPress={() => setEditUnit(value)}
                />
              ))}
            </View>
          </View>

          <View style={styles.editField}>
            <Text style={[styles.editLabel, { color: theme.text }]}>
              {pick('Batas layak konsumsi', 'Best before')}
            </Text>
            <ExpiryPicker
              value={editExpiry}
              minimumDate={new Date()}
              onValueChange={setEditExpiry}
            />
          </View>

          <TextField
            label={pick('Alamat pengambilan', 'Pickup address')}
            value={editAddress}
            onChangeText={setEditAddress}
            placeholder={pick('Alamat lengkap', 'Full address')}
            multiline
          />
          <TextField
            label={pick('Catatan kondisi (opsional)', 'Condition notes (optional)')}
            value={editDescription}
            onChangeText={setEditDescription}
            placeholder={pick('Contoh: masih hangat', 'e.g. still warm')}
            multiline
          />

          <SpringPressable
            onPress={saveEdit}
            disabled={savingEdit}
            scaleTo={0.96}
            haptic="impact"
            accessibilityRole="button"
            style={[
              styles.primaryAction,
              { backgroundColor: theme.primary, opacity: savingEdit ? 0.6 : 1 },
            ]}
          >
            {savingEdit ? (
              <ActivityIndicator color={theme.primaryForeground} size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={19} color={theme.primaryForeground} />
                <Text style={[styles.primaryActionText, { color: theme.primaryForeground }]}>
                  {pick('Simpan perubahan', 'Save changes')}
                </Text>
              </>
            )}
          </SpringPressable>
        </Card>
      </Screen>
    );
  }

  const statusSteps: { status: DonationStatus; label: string; hint: string }[] = [
    {
      status: 'available',
      label: pick('Donasi tersedia', 'Donation available'),
      hint: pick('Ditampilkan untuk mitra penyalur', 'Visible to distribution partners'),
    },
    {
      status: 'claimed',
      label: pick('Diklaim mitra', 'Claimed by partner'),
      hint: pick('Mitra sedang dalam proses penjemputan', 'Partner is picking up the food'),
    },
    {
      status: 'delivered',
      label: pick('Selesai disalurkan', 'Delivered'),
      hint: pick('Makanan berhasil diterima penerima', 'Food has been delivered to recipients'),
    },
  ];

  const isLive = donation.status === 'available' || donation.status === 'claimed';
  const currentStep = statusSteps.findIndex((step) => step.status === donation.status);
  const tone = STATUS_TONE[donation.status];

  const infoItems: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { icon: 'location-outline', label: pick('Alamat pengambilan', 'Pickup address'), value: donation.pickup_address },
    { icon: 'calendar-outline', label: pick('Dicatat pada', 'Created at'), value: formatDateTime(donation.created_at) },
    ...(donation.updated_at
      ? [{ icon: 'refresh-outline' as const, label: pick('Terakhir diperbarui', 'Last updated'), value: formatDateTime(donation.updated_at) }]
      : []),
    ...(donation.description
      ? [{ icon: 'document-text-outline' as const, label: pick('Kondisi / catatan', 'Condition / notes'), value: donation.description }]
      : []),
  ];

  return (
    <Screen
      back
      title={donation.food_name}
      description={categoryLabel(donation.category, lang)}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void load();
            void refreshReviews.current?.();
          }}
          tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card}
        />
      }
    >
      {/* Hero Media + Status Pill */}
      <View style={[styles.mediaCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {donation.image_url ? (
          <SpringPressable
            onPress={() => setPhotoOpen(true)}
            scaleTo={0.985}
            accessibilityRole="button"
            accessibilityLabel={pick(`Perbesar foto ${donation.food_name}`, `Expand photo of ${donation.food_name}`)}
          >
            <Image
              source={donation.image_url}
              cachePolicy="memory-disk"
              contentFit="cover"
              accessibilityLabel={pick(`Foto ${donation.food_name}`, `Photo of ${donation.food_name}`)}
              style={styles.photo}
            />
            <View style={styles.expandHint}>
              <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
              <Text style={styles.expandHintText}>{pick('Perbesar', 'Expand')}</Text>
            </View>
          </SpringPressable>
        ) : (
          <View style={[styles.photoPlaceholder, { backgroundColor: theme.secondary }]}>
            <Ionicons name="restaurant-outline" size={42} color={theme.primary} />
          </View>
        )}
        <View style={[styles.floatingStatus, { backgroundColor: theme[tone.bg] }]}>
          <View style={[styles.statusDot, { backgroundColor: theme[tone.dot] }]} />
          <Text style={[styles.statusText, { color: theme[tone.ink] }]}>
            {statusLabel(donation.status, lang)}
          </Text>
        </View>
        <View style={styles.floatingMetaPill}>
          <Text style={styles.floatingMetaText}>
            {categoryLabel(donation.category, lang)} · {donation.quantity.toLocaleString(locale)} {unitLabel(donation.unit, lang)}
          </Text>
        </View>
      </View>

      <PhotoLightbox
        uri={donation.image_url}
        caption={`${donation.food_name} · ${donation.quantity.toLocaleString(locale)} ${unitLabel(donation.unit, lang)}`}
        visible={photoOpen}
        onClose={() => setPhotoOpen(false)}
      />

      {/* Pickup Verification Code Card (Option A: Provider holds 4-digit code) */}
      {donation.status === 'claimed' && activePickup ? (
        <HeroCard>
          <View style={styles.pickupHeader}>
            <View style={styles.pickupTitleRow}>
              <Ionicons name="key-outline" size={16} color="#FFEBB7" />
              <Text style={styles.pickupEyebrow}>
                {pick('KODE SERAH-TERIMA', 'HANDOVER CODE')}
              </Text>
            </View>
            <View style={styles.pickupStatusPill}>
              <Text style={styles.pickupStatusText}>
                {activePickup.status === 'in_transit'
                  ? pick('Sedang dijemput', 'Picking up')
                  : pick('Menunggu jemput', 'Awaiting pickup')}
              </Text>
            </View>
          </View>

          <HeroGlassStrip contentStyle={styles.pickupCodeStrip}>
            {activePickup.pickup_code.split('').map((digit, idx) => (
              <View key={`${idx}-${digit}`} style={styles.pickupDigitBox}>
                <Text style={styles.pickupDigitText}>{digit}</Text>
              </View>
            ))}
          </HeroGlassStrip>

          <Text style={styles.pickupHint}>
            {activePickup.partner_name
              ? pick(
                  `Tunjukkan kode ini ke ${activePickup.partner_name} saat serah-terima. +10 poin masuk otomatis setelah dikonfirmasi.`,
                  `Show this code to ${activePickup.partner_name} at handover. +10 points are awarded automatically once confirmed.`
                )
              : pick(
                  'Tunjukkan kode 4 digit ini ke mitra saat serah-terima. +10 poin masuk otomatis setelah dikonfirmasi.',
                  'Show this 4-digit code to the partner at handover. +10 points are awarded automatically once confirmed.'
                )}
          </Text>
        </HeroCard>
      ) : null}

      {/* Quick Meta Strip */}
      <View style={styles.quickMetaRow}>
        <View style={[styles.quickMetaBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.quickMetaIcon, { backgroundColor: theme.secondary }]}>
            <Ionicons name="cube-outline" size={16} color={theme.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.infoLabel, { color: theme.textSecondary }]} numberOfLines={1}>
              {pick('Jumlah', 'Quantity')}
            </Text>
            <Text style={[styles.quickMetaValue, { color: theme.text }]} numberOfLines={1}>
              {donation.quantity.toLocaleString(locale)} {unitLabel(donation.unit, lang)}
            </Text>
          </View>
        </View>
        <SpringPressable
          onPress={() => setExpiryDetailOpen(true)}
          scaleTo={0.97}
          haptic
          accessibilityRole="button"
          accessibilityLabel={pick(
            `Layak sampai ${formatShortExpiry(donation.expiry_time)}. Ketuk untuk detail`,
            `Best before ${formatShortExpiry(donation.expiry_time)}. Tap for details`
          )}
          style={[styles.quickMetaBox, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <View style={[styles.quickMetaIcon, { backgroundColor: theme.soonSoft }]}>
            <Ionicons name="time-outline" size={16} color={theme.soonInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.expiryLabelRow}>
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                {pick('Layak sampai', 'Best before')}
              </Text>
              <Ionicons name="chevron-forward" size={12} color={theme.textSecondary} />
            </View>
            <Text style={[styles.quickMetaValue, { color: theme.text }]} numberOfLines={2}>
              {formatShortExpiry(donation.expiry_time)}
            </Text>
          </View>
        </SpringPressable>
      </View>

      <Modal
        visible={expiryDetailOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setExpiryDetailOpen(false)}
      >
        <View style={styles.passBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setExpiryDetailOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={pick('Tutup detail batas konsumsi', 'Close best-before details')}
          />
          <View style={[styles.passSheet, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.passTopBar}>
              <View style={styles.passBrandRow}>
                <View style={[styles.quickMetaIcon, { backgroundColor: theme.soonSoft }]}>
                  <Ionicons name="time-outline" size={18} color={theme.soonInk} />
                </View>
                <Text style={[styles.expiryModalTitle, { color: theme.text }]}>
                  {pick('Batas Konsumsi', 'Best Before')}
                </Text>
              </View>
              <SpringPressable
                onPress={() => setExpiryDetailOpen(false)}
                scaleTo={0.88}
                accessibilityRole="button"
                accessibilityLabel={pick('Tutup', 'Close')}
                style={[styles.passCloseBtn, { backgroundColor: theme.muted }]}
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </SpringPressable>
            </View>

            <View style={[styles.expiryInfoPanel, { backgroundColor: theme.muted }]}>
              <Text style={[styles.expiryFullDate, { color: theme.text }]}>
                {fullDateFormat.format(new Date(donation.expiry_time))}
              </Text>
              <View style={styles.expiryClockRow}>
                <Ionicons name="alarm-outline" size={18} color={theme.primary} />
                <Text style={[styles.expiryClockText, { color: theme.primary }]}>
                  {pick('Pukul', 'At')} {timeFormat.format(new Date(donation.expiry_time))}
                </Text>
              </View>
            </View>

            <View style={{ alignItems: 'flex-start' }}>
              <Freshness expiry={donation.expiry_time} />
            </View>

            <Text style={[styles.passFooterNote, { color: theme.textSecondary }]}>
              {pick(
                'Pastikan penjemputan dan penyaluran selesai sebelum waktu di atas agar kualitas makanan tetap aman dikonsumsi.',
                'Please complete pickup and distribution before the time above so the food remains fresh and safe.'
              )}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Freshness + Details Card */}
      <Card style={styles.detailCard}>
        {isLive ? (
          <View style={[styles.freshnessBox, { borderBottomColor: theme.border }]}>
            <Freshness expiry={donation.expiry_time} />
          </View>
        ) : null}

        {infoItems.map((item, idx) => (
          <View
            key={item.label}
            style={[
              styles.infoRow,
              idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <View style={[styles.infoIcon, { backgroundColor: theme.secondary }]}>
              <Ionicons name={item.icon} size={17} color={theme.primary} />
            </View>
            <View style={styles.infoCopy}>
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>{item.label}</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{item.value}</Text>
            </View>
          </View>
        ))}
      </Card>

      {/* Map Card */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="map-outline" size={19} color={theme.primary} />
          <Text style={[styles.section, { color: theme.text }]}>
            {pick('Lokasi pengambilan', 'Pickup location')}
          </Text>
        </View>
        {donation.latitude !== null && donation.longitude !== null ? (
          <>
            <PickupMap latitude={donation.latitude} longitude={donation.longitude} title={donation.food_name} />
            <SpringPressable
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${donation.latitude},${donation.longitude}`
                )
              }
              scaleTo={0.96}
              accessibilityRole="button"
              style={[
                styles.outlineAction,
                { borderColor: theme.border, backgroundColor: theme.muted },
              ]}
            >
              <Ionicons name="navigate-outline" size={17} color={theme.primary} />
              <Text style={[styles.outlineActionText, { color: theme.primary }]}>
                {pick('Buka petunjuk arah', 'Open directions')}
              </Text>
            </SpringPressable>
          </>
        ) : (
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {pick(
              'Titik peta tidak ditambahkan. Mitra dapat menggunakan alamat pengambilan di atas.',
              'No map pin added. Partners can use the pickup address above.'
            )}
          </Text>
        )}
      </Card>

      {/* Timeline Stepper Card */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="git-commit-outline" size={19} color={theme.primary} />
          <Text style={[styles.section, { color: theme.text }]}>
            {pick('Perjalanan donasi', 'Donation progress')}
          </Text>
        </View>
        {donation.status === 'cancelled' ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.urgentSoft }]}>
            <Ionicons name="close-circle" size={18} color={theme.urgentInk} />
            <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>
              {pick('Donasi ini telah dibatalkan.', 'This donation has been cancelled.')}
            </Text>
          </View>
        ) : (
          <View style={styles.stepper}>
            {statusSteps.map((step, index) => {
              const reached = index <= currentStep;
              const isLast = index === statusSteps.length - 1;
              return (
                <View key={step.status} style={styles.stepRow}>
                  <View style={styles.stepIndicatorCol}>
                    <View
                      style={[
                        styles.stepCircle,
                        {
                          backgroundColor: reached ? theme.primary : theme.muted,
                          borderColor: reached ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      {reached ? (
                        <Ionicons name="checkmark" size={12} color={theme.primaryForeground} />
                      ) : null}
                    </View>
                    {!isLast ? (
                      <View
                        style={[
                          styles.stepLine,
                          { backgroundColor: index < currentStep ? theme.primary : theme.border },
                        ]}
                      />
                    ) : null}
                  </View>
                  <View style={styles.stepCopy}>
                    <Text
                      style={[
                        styles.stepLabel,
                        { color: reached ? theme.text : theme.textSecondary },
                      ]}
                    >
                      {step.label}
                    </Text>
                    <Text style={[styles.stepHint, { color: theme.textSecondary }]}>
                      {step.hint}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {donation.status === 'delivered' && session ? (
        <Reviews key={donation.id} ref={refreshReviews} donationId={donation.id} providerId={session.user.id} />
      ) : null}

      {/* Actions */}
      <View style={styles.actionsGroup}>
        {!['available', 'cancelled'].includes(donation.status) ? (
          <SpringPressable
            onPress={openChat}
            scaleTo={0.96}
            haptic="impact"
            accessibilityRole="button"
            style={[
              styles.primaryAction,
              { backgroundColor: theme.primary },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={19} color={theme.primaryForeground} />
            <Text style={[styles.primaryActionText, { color: theme.primaryForeground }]}>
              {pick('Chat dengan mitra', 'Chat with partner')}
            </Text>
          </SpringPressable>
        ) : null}

        {donation.status === 'available' ? (
          <>
            <SpringPressable
              onPress={startEditing}
              scaleTo={0.96}
              haptic="impact"
              accessibilityRole="button"
              style={[
                styles.primaryAction,
                { backgroundColor: theme.primary },
              ]}
            >
              <Ionicons name="create-outline" size={19} color={theme.primaryForeground} />
              <Text style={[styles.primaryActionText, { color: theme.primaryForeground }]}>
                {pick('Edit donasi', 'Edit donation')}
              </Text>
            </SpringPressable>

            <SpringPressable
              disabled={cancelling}
              onPress={() => setConfirmingCancel(true)}
              scaleTo={0.96}
              accessibilityRole="button"
              style={[
                styles.dangerAction,
                {
                  backgroundColor: theme.urgentSoft,
                  opacity: cancelling ? 0.5 : 1,
                },
              ]}
            >
              {cancelling ? (
                <ActivityIndicator color={theme.urgentInk} size="small" />
              ) : (
                <>
                  <Ionicons name="close-circle-outline" size={19} color={theme.urgentInk} />
                  <Text style={[styles.dangerActionText, { color: theme.urgentInk }]}>
                    {pick('Batalkan donasi', 'Cancel donation')}
                  </Text>
                </>
              )}
            </SpringPressable>
          </>
        ) : (
          <Text style={[styles.footnote, { color: theme.textSecondary }]}>
            {pick(
              'Donasi hanya bisa diedit atau dibatalkan selama berstatus Tersedia.',
              'Donations can only be edited or cancelled while Available.'
            )}
          </Text>
        )}
      </View>

      <ConfirmSheet
        visible={confirmingCancel}
        tone="danger"
        icon="warning-outline"
        title={pick('Batalkan donasi ini?', 'Cancel this donation?')}
        subtitle={`${donation.food_name} · ${donation.quantity.toLocaleString(locale)} ${unitLabel(donation.unit, lang)}`}
        bullets={[
          {
            icon: 'eye-off-outline',
            text: pick(
              'Donasi ini tidak akan muncul lagi di daftar mitra penyalur.',
              'This donation will no longer appear to distribution partners.'
            ),
          },
          {
            icon: 'lock-closed-outline',
            text: pick(
              'Donasi yang sudah dibatalkan tidak bisa diaktifkan kembali.',
              'Cancelled donations cannot be reactivated.'
            ),
          },
        ]}
        confirmLabel={pick('Ya, batalkan donasi', 'Yes, cancel donation')}
        cancelLabel={pick('Kembali, jangan batalkan', 'Go back, keep donation')}
        loading={cancelling}
        onConfirm={cancel}
        onClose={() => setConfirmingCancel(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.four, gap: Spacing.three },
  mediaCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  photo: { width: '100%', height: 224 },
  photoPlaceholder: { width: '100%', height: 156, alignItems: 'center', justifyContent: 'center' },
  floatingStatus: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 999,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: jakartaFont('bold'), fontSize: 12 },
  expandHint: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14, 36, 71, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  expandHintText: { color: '#FFFFFF', fontFamily: jakartaFont('bold'), fontSize: 11.5 },

  detailCard: { paddingVertical: 8, gap: 0 },
  freshnessBox: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCopy: { flex: 1, gap: 2 },
  infoLabel: { fontFamily, fontSize: 12 },
  infoValue: { fontFamily: jakartaFont('semibold'), fontSize: 14.5, lineHeight: 20 },

  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { fontFamily: jakartaFont('extrabold'), fontSize: 17, letterSpacing: -0.3 },
  body: { fontFamily, fontSize: 14, lineHeight: 21 },

  outlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
  },
  outlineActionText: { fontFamily: jakartaFont('bold'), fontSize: 14 },

  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
  },
  cancelledText: { fontFamily: jakartaFont('bold'), fontSize: 14 },

  stepper: { gap: 2 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepIndicatorCol: { alignItems: 'center', width: 22 },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { width: 2, flex: 1, minHeight: 22, marginVertical: 2 },
  stepCopy: { flex: 1, paddingBottom: 14, gap: 2 },
  stepLabel: { fontFamily: jakartaFont('bold'), fontSize: 14.5 },
  stepHint: { fontFamily, fontSize: 12.5 },

  actionsGroup: { gap: 10 },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
  },
  primaryActionText: { fontFamily: jakartaFont('bold'), fontSize: 15.5 },
  dangerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 14,
  },
  dangerActionText: { fontFamily: jakartaFont('bold'), fontSize: 15 },
  footnote: { fontFamily, fontSize: 12.5, textAlign: 'center' },

  editCard: { gap: 14 },
  editField: { gap: Spacing.two },
  editLabel: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  editChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },

  pickupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickupEyebrow: {
    color: '#FFEBB7',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11,
    letterSpacing: 0.7,
  },
  pickupStatusPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pickupStatusText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11,
  },
  pickupCodeStrip: {
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  pickupDigitBox: {
    width: 48,
    height: 52,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupDigitText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 27,
    letterSpacing: -0.5,
  },
  pickupHint: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontFamily,
    fontSize: 12,
    lineHeight: 17.5,
  },
  passBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 12, 24, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  passSheet: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 28,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  passTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  passCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passFooterNote: {
    fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  floatingMetaPill: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    backgroundColor: 'rgba(14, 36, 71, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  floatingMetaText: { color: '#FFFFFF', fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  quickMetaRow: { flexDirection: 'row', gap: 10 },
  quickMetaBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  quickMetaIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  quickMetaValue: { fontFamily: jakartaFont('extrabold'), fontSize: 13.5, marginTop: 1, lineHeight: 18 },
  expiryLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  expiryModalTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 17 },
  expiryInfoPanel: { borderRadius: 16, padding: 14, gap: 6 },
  expiryFullDate: { fontFamily: jakartaFont('bold'), fontSize: 15.5, lineHeight: 22 },
  expiryClockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  expiryClockText: { fontFamily: jakartaFont('extrabold'), fontSize: 18 },
});
