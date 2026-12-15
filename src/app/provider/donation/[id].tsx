import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton as Action } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { PickupMap } from '@/components/pickup-map';
import { Reviews } from '@/components/reviews';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { STATUS_LABEL, type DonationStatus } from '@/lib/donations';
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

const dateTimeFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatDateTime(value: string) {
  return dateTimeFormat.format(new Date(value));
}

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  available: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  claimed: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  delivered: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

const STATUS_STEPS: { status: DonationStatus; label: string; hint: string }[] = [
  { status: 'available', label: 'Donasi tersedia', hint: 'Ditampilkan untuk mitra penyalur' },
  { status: 'claimed', label: 'Diklaim mitra', hint: 'Mitra sedang dalam proses penjemputan' },
  { status: 'delivered', label: 'Selesai disalurkan', hint: 'Makanan berhasil diterima penerima' },
];

export default function ProviderDonationDetail() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const [cancelling, setCancelling] = useState(false);
  const refreshReviews = useRef<() => Promise<void>>(null);

  const { data: donation, loading, refreshing, error: loadError, refresh: load } = useLoad(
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
        return data as Donation;
      },
      [id, session?.user.id]
    ),
    null as Donation | null
  );

  const cancel = async () => {
    if (!donation || cancelling || donation.status !== 'available') return;
    setCancelling(true);
    try {
      const { data, error } = await supabase.rpc('cancel_donation', { p_donation_id: donation.id } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result?.success === false) throw new Error(result.error ?? 'Gagal membatalkan donasi');
      Alert.alert('Donasi dibatalkan', 'Donasi tidak lagi tersedia untuk mitra.');
      await load();
    } catch (error) {
      Alert.alert('Gagal membatalkan donasi', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setCancelling(false);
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
      Alert.alert('Chat belum tersedia', order.error?.message ?? 'Belum ada mitra yang mengklaim donasi ini.');
      return;
    }
    const { data, error } = await supabase
      .from('chat_threads')
      .select('id')
      .eq('donation_id', donation.id)
      .eq('provider_id', session!.user.id)
      .eq('partner_id', order.data.partner_id)
      .maybeSingle();
    if (error || !data) {
      Alert.alert('Chat belum tersedia', error?.message ?? 'Mitra belum memulai percakapan.');
      return;
    }
    router.push({ pathname: '/provider/messages', params: { thread: data.id } });
  };

  if (loading && !refreshing) {
    return (
      <Screen back title="Detail donasi">
        <ListSkeleton />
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
          <Action label="Coba lagi" onPress={load} />
          <Action label="Kembali" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  if (!donation) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            Donasi tidak ditemukan atau bukan milik akun Anda.
          </Text>
          <Action label="Kembali ke daftar" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const isLive = donation.status === 'available' || donation.status === 'claimed';
  const currentStep = STATUS_STEPS.findIndex((step) => step.status === donation.status);
  const tone = STATUS_TONE[donation.status];

  const infoItems: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { icon: 'cube-outline', label: 'Jumlah', value: `${donation.quantity} ${donation.unit}` },
    { icon: 'time-outline', label: 'Batas kelayakan', value: formatDateTime(donation.expiry_time) },
    { icon: 'calendar-outline', label: 'Dicatat pada', value: formatDateTime(donation.created_at) },
    ...(donation.updated_at
      ? [{ icon: 'refresh-outline' as const, label: 'Terakhir diperbarui', value: formatDateTime(donation.updated_at) }]
      : []),
    { icon: 'location-outline', label: 'Alamat pengambilan', value: donation.pickup_address },
    ...(donation.description
      ? [{ icon: 'document-text-outline' as const, label: 'Kondisi / catatan', value: donation.description }]
      : []),
  ];

  return (
    <Screen
      back
      title={donation.food_name}
      description={donation.category}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void load();
            void refreshReviews.current?.();
          }}
          tintColor={theme.primary}
        />
      }
    >
      {/* Hero Media + Status Pill */}
      <View style={[styles.mediaCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {donation.image_url ? (
          <Image
            source={donation.image_url}
            cachePolicy="memory-disk"
            contentFit="cover"
            accessibilityLabel={`Foto ${donation.food_name}`}
            style={styles.photo}
          />
        ) : (
          <View style={[styles.photoPlaceholder, { backgroundColor: theme.secondary }]}>
            <Ionicons name="restaurant-outline" size={42} color={theme.primary} />
          </View>
        )}
        <View style={[styles.floatingStatus, { backgroundColor: theme[tone.bg] }]}>
          <View style={[styles.statusDot, { backgroundColor: theme[tone.dot] }]} />
          <Text style={[styles.statusText, { color: theme[tone.ink] }]}>
            {STATUS_LABEL[donation.status]}
          </Text>
        </View>
      </View>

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
          <Text style={[styles.section, { color: theme.text }]}>Lokasi pengambilan</Text>
        </View>
        {donation.latitude !== null && donation.longitude !== null ? (
          <>
            <PickupMap latitude={donation.latitude} longitude={donation.longitude} title={donation.food_name} />
            <Pressable
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${donation.latitude},${donation.longitude}`
                )
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.outlineAction,
                { borderColor: theme.border, backgroundColor: theme.muted, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons name="navigate-outline" size={17} color={theme.primary} />
              <Text style={[styles.outlineActionText, { color: theme.primary }]}>
                Buka petunjuk arah
              </Text>
            </Pressable>
          </>
        ) : (
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            Titik peta tidak ditambahkan. Mitra dapat menggunakan alamat pengambilan di atas.
          </Text>
        )}
      </Card>

      {/* Timeline Stepper Card */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="git-commit-outline" size={19} color={theme.primary} />
          <Text style={[styles.section, { color: theme.text }]}>Perjalanan donasi</Text>
        </View>
        {donation.status === 'cancelled' ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.urgentSoft }]}>
            <Ionicons name="close-circle" size={18} color={theme.urgentInk} />
            <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>
              Donasi ini telah dibatalkan.
            </Text>
          </View>
        ) : (
          <View style={styles.stepper}>
            {STATUS_STEPS.map((step, index) => {
              const reached = index <= currentStep;
              const isLast = index === STATUS_STEPS.length - 1;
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
          <Pressable
            onPress={openChat}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryAction,
              { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={19} color={theme.primaryForeground} />
            <Text style={[styles.primaryActionText, { color: theme.primaryForeground }]}>
              Chat dengan mitra
            </Text>
          </Pressable>
        ) : null}

        {donation.status === 'available' ? (
          <Pressable
            disabled={cancelling}
            onPress={() =>
              Alert.alert(
                'Batalkan donasi ini?',
                `"${donation.food_name}" tidak lagi muncul di daftar mitra.`,
                [
                  { text: 'Jangan batalkan', style: 'cancel' },
                  { text: 'Batalkan donasi', style: 'destructive', onPress: cancel },
                ]
              )
            }
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dangerAction,
              {
                backgroundColor: theme.urgentSoft,
                opacity: cancelling ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            {cancelling ? (
              <ActivityIndicator color={theme.urgentInk} size="small" />
            ) : (
              <>
                <Ionicons name="close-circle-outline" size={19} color={theme.urgentInk} />
                <Text style={[styles.dangerActionText, { color: theme.urgentInk }]}>
                  Batalkan donasi
                </Text>
              </>
            )}
          </Pressable>
        ) : (
          <Text style={[styles.footnote, { color: theme.textSecondary }]}>
            Donasi hanya bisa dibatalkan selama berstatus Tersedia.
          </Text>
        )}
      </View>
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
});
