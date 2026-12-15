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

import { PrimaryButton as Button } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { PickupMap } from '@/components/pickup-map';
import { Reviews } from '@/components/reviews';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { STATUS_LABEL, type DonationStatus } from '@/lib/donations';
import { canClaimDonation } from '@/lib/feature-rules';
import { supabase } from '@/lib/supabase';

type Donation = {
  id: string;
  status: DonationStatus;
  provider_id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_time: string;
  pickup_address: string;
  description: string | null;
  image_url: string | null;
  latitude: number | null;
  longitude: number | null;
  profiles: { organization_name: string } | null;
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

const STATUS_STEPS: { status: DonationStatus; label: string }[] = [
  { status: 'available', label: 'Tersedia' },
  { status: 'claimed', label: 'Diklaim' },
  { status: 'delivered', label: 'Disalurkan' },
];

export default function PartnerDonationDetail() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const refreshReviews = useRef<() => Promise<void>>(null);
  const now = useNow();

  const { data: donation, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const { data, error } = await supabase
          .from('donations')
          .select(
            'id, status, provider_id, food_name, category, quantity, unit, expiry_time, pickup_address, description, image_url, latitude, longitude, profiles!donations_provider_id_fkey(organization_name)'
          )
          .eq('id', id)
          .abortSignal(signal)
          .single();
        if (error) throw new Error(error.message);
        return data as unknown as Donation;
      },
      [id]
    ),
    null as Donation | null
  );

  const claim = async () => {
    if (!donation || busy || !canClaimDonation(donation.status, donation.expiry_time, !!profile?.is_verified)) {
      Alert.alert('Donasi tidak dapat diklaim', 'Donasi tidak tersedia, kedaluwarsa, atau akun belum terverifikasi.');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('claim_donation', { p_donation_id: donation.id });
      const result = data as { success: boolean; error?: string } | null;
      if (error) throw error;
      if (!result?.success) throw new Error(result?.error ?? 'Gagal mengklaim donasi');
      Alert.alert('Donasi diklaim', 'Cek menu Pesanan saya untuk melihat statusnya.');
      router.replace('/partner/orders');
    } catch (error) {
      Alert.alert('Gagal mengklaim', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const openChat = async () => {
    if (!donation || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('get_or_create_donation_chat', { p_donation_id: donation.id } as never);
      if (error) throw error;
      router.push({ pathname: '/partner/messages', params: { thread: String(data) } });
    } catch (error) {
      Alert.alert('Chat belum bisa dibuka', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusy(false);
    }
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
          <Button label="Coba lagi" onPress={load} />
          <Button label="Kembali" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  if (!donation) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            Donasi tidak ditemukan atau tidak tersedia.
          </Text>
          <Button label="Kembali ke donasi" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const hasLocation = donation.latitude !== null && donation.longitude !== null;
  const tone = STATUS_TONE[donation.status];
  const currentStep = STATUS_STEPS.findIndex((s) => s.status === donation.status);
  const claimable = canClaimDonation(donation.status, donation.expiry_time, !!profile?.is_verified, now);

  const infoItems: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { icon: 'storefront-outline', label: 'Penyedia', value: donation.profiles?.organization_name ?? 'Penyedia' },
    { icon: 'cube-outline', label: 'Jumlah', value: `${donation.quantity} ${donation.unit}` },
    { icon: 'time-outline', label: 'Batas layak konsumsi', value: formatDateTime(donation.expiry_time) },
    { icon: 'location-outline', label: 'Alamat pengambilan', value: donation.pickup_address },
    ...(donation.description
      ? [{ icon: 'document-text-outline' as const, label: 'Catatan penyedia', value: donation.description }]
      : []),
  ];

  return (
    <Screen
      back
      title={donation.food_name}
      description={`${donation.profiles?.organization_name ?? 'Penyedia'} · ${donation.category}`}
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
      {/* Hero Media */}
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

      {/* Details Card */}
      <Card style={styles.detailCard}>
        <View style={[styles.freshnessBox, { borderBottomColor: theme.border }]}>
          <Freshness expiry={donation.expiry_time} />
        </View>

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
        {hasLocation ? (
          <>
            <PickupMap latitude={donation.latitude!} longitude={donation.longitude!} title={donation.food_name} />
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
            Penyedia belum menambahkan titik peta. Gunakan alamat pengambilan di atas.
          </Text>
        )}
      </Card>

      {/* Stepper Card */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="git-commit-outline" size={19} color={theme.primary} />
          <Text style={[styles.section, { color: theme.text }]}>Tahap donasi</Text>
        </View>
        {donation.status === 'cancelled' ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.urgentSoft }]}>
            <Ionicons name="close-circle" size={18} color={theme.urgentInk} />
            <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>Donasi dibatalkan</Text>
          </View>
        ) : (
          <View style={styles.horizontalSteps}>
            {STATUS_STEPS.map((step, i) => {
              const reached = i <= currentStep;
              return (
                <View key={step.status} style={styles.hStepItem}>
                  <View
                    style={[
                      styles.hStepDot,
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
                  <Text
                    style={[
                      styles.hStepLabel,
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
      </Card>

      {/* Actions */}
      <View style={styles.actionsGroup}>
        <Pressable
          disabled={busy || !claimable}
          onPress={() =>
            Alert.alert('Klaim donasi ini?', `${donation.food_name} · ${donation.quantity} ${donation.unit}`, [
              { text: 'Batal', style: 'cancel' },
              { text: 'Klaim', onPress: claim },
            ])
          }
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryAction,
            {
              backgroundColor: claimable ? theme.primary : theme.muted,
              opacity: busy ? 0.6 : pressed && claimable ? 0.85 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={theme.primaryForeground} size="small" />
          ) : (
            <>
              <Ionicons
                name="bag-check-outline"
                size={19}
                color={claimable ? theme.primaryForeground : theme.textSecondary}
              />
              <Text
                style={[
                  styles.primaryActionText,
                  { color: claimable ? theme.primaryForeground : theme.textSecondary },
                ]}
              >
                Klaim donasi
              </Text>
            </>
          )}
        </Pressable>

        {!['cancelled', 'delivered'].includes(donation.status) ? (
          <Pressable
            onPress={openChat}
            disabled={busy || !profile?.is_verified}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.outlineAction,
              {
                borderColor: theme.border,
                backgroundColor: theme.card,
                opacity: busy || !profile?.is_verified ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.primary} />
            <Text style={[styles.outlineActionText, { color: theme.primary }]}>
              Hubungi penyedia
            </Text>
          </Pressable>
        ) : null}

        {!canClaimDonation(donation.status, donation.expiry_time, true, now) ? (
          <Text style={[styles.footnote, { color: theme.textSecondary }]}>
            Donasi ini sudah tidak tersedia untuk diklaim.
          </Text>
        ) : null}

        {profile && !profile.is_verified ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.soonSoft }]}>
            <Ionicons name="shield-half-outline" size={18} color={theme.soonInk} />
            <Text style={[styles.cancelledText, { color: theme.soonInk, flex: 1 }]}>
              Akun belum diverifikasi, jadi belum dapat menghubungi penyedia atau mengklaim donasi.
            </Text>
          </View>
        ) : null}
      </View>

      {donation.status !== 'available' ? (
        <Reviews key={donation.id} ref={refreshReviews} donationId={donation.id} providerId={donation.provider_id} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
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
  freshnessBox: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  infoIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  infoCopy: { flex: 1, gap: 2 },
  infoLabel: { fontFamily, fontSize: 12 },
  infoValue: { fontFamily: jakartaFont('semibold'), fontSize: 14.5, lineHeight: 20 },

  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { fontFamily: jakartaFont('extrabold'), fontSize: 17, letterSpacing: -0.3 },
  body: { fontFamily, fontSize: 14, lineHeight: 21 },

  horizontalSteps: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  hStepItem: { flex: 1, alignItems: 'center', gap: 6 },
  hStepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hStepLabel: { fontFamily: jakartaFont('bold'), fontSize: 12.5, textAlign: 'center' },

  cancelledBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  cancelledText: { fontFamily: jakartaFont('bold'), fontSize: 13.5, lineHeight: 19 },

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
  outlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
  },
  outlineActionText: { fontFamily: jakartaFont('bold'), fontSize: 14.5 },
  footnote: { fontFamily, fontSize: 12.5, textAlign: 'center' },
});
