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
import { PrimaryButton as Button } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { PhotoLightbox } from '@/components/photo-lightbox';
import { PickupMap } from '@/components/pickup-map';
import { Reviews } from '@/components/reviews';
import { Card, Screen } from '@/components/screen';
import { DonationDetailSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing, Theme, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { type DonationStatus } from '@/lib/donations';
import { canClaimDonation } from '@/lib/feature-rules';
import { categoryLabel, statusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { schedulePickupReminder } from '@/lib/pickup-reminders';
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

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  available: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  claimed: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  delivered: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

const STATUS_STEP_KEYS: DonationStatus[] = ['available', 'claimed', 'delivered'];

export default function PartnerDonationDetail() {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [confirmingClaim, setConfirmingClaim] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [expiryDetailOpen, setExpiryDetailOpen] = useState(false);
  const refreshReviews = useRef<() => Promise<void>>(null);
  const now = useNow();

  const { shortDateFormat, timeFormat, fullDateFormat } = useMemo(
    () => ({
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

  const formatShortExpiry = (value: string) => {
    const d = new Date(value);
    return `${shortDateFormat.format(d)} · ${timeFormat.format(d)}`;
  };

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
      Alert.alert(
        pick('Donasi tidak dapat diklaim', 'Donation cannot be claimed'),
        pick(
          'Donasi tidak tersedia, kedaluwarsa, atau akun belum terverifikasi.',
          'Donation is unavailable, expired, or your account is not verified yet.'
        )
      );
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('claim_donation', { p_donation_id: donation.id });
      const result = data as { success: boolean; order_id?: string; error?: string } | null;
      if (error) throw error;
      if (!result?.success) {
        throw new Error(result?.error ?? pick('Gagal mengklaim donasi', 'Failed to claim donation'));
      }
      const reminder = result.order_id
        ? await schedulePickupReminder({
            orderId: result.order_id,
            foodName: donation.food_name,
            expiryTime: donation.expiry_time,
            lang,
          })
        : { scheduled: false };
      setConfirmingClaim(false);
      toast.show({
        title: pick('Donasi diklaim', 'Donation claimed'),
        message: reminder.scheduled
          ? pick(
              `Pengingat dipasang ${reminder.leadMinutes} menit sebelum kedaluwarsa.`,
              `Reminder set for ${reminder.leadMinutes} minutes before expiry.`
            )
          : pick('Pantau penjemputannya di menu Pesanan saya.', 'Track your pickup in My orders.'),
      });
      router.replace('/partner/orders');
    } catch (error) {
      Alert.alert(
        pick('Gagal mengklaim', 'Claim failed'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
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
      Alert.alert(
        pick('Chat belum bisa dibuka', 'Unable to open chat'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusy(false);
    }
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
          <Button label={pick('Coba lagi', 'Try again')} onPress={load} />
          <Button label={pick('Kembali', 'Back')} onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  if (!donation) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {pick('Donasi tidak ditemukan atau tidak tersedia.', 'Donation not found or unavailable.')}
          </Text>
          <Button label={pick('Kembali ke donasi', 'Back to donations')} onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const hasLocation = donation.latitude !== null && donation.longitude !== null;
  const tone = STATUS_TONE[donation.status];
  const currentStep = STATUS_STEP_KEYS.findIndex((s) => s === donation.status);
  const claimable = canClaimDonation(donation.status, donation.expiry_time, !!profile?.is_verified, now);
  const providerName = donation.profiles?.organization_name ?? pick('Penyedia', 'Provider');

  const infoItems: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { icon: 'storefront-outline', label: pick('Penyedia', 'Provider'), value: providerName },
    { icon: 'location-outline', label: pick('Alamat pengambilan', 'Pickup address'), value: donation.pickup_address },
    ...(donation.description
      ? [{ icon: 'document-text-outline' as const, label: pick('Catatan penyedia', 'Provider notes'), value: donation.description }]
      : []),
  ];

  return (
    <Screen
      back
      title={donation.food_name}
      description={`${providerName} · ${categoryLabel(donation.category, lang)}`}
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
      {/* Hero Media */}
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

      {/* Expiry Detail Modal */}
      <Modal
        visible={expiryDetailOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setExpiryDetailOpen(false)}
      >
        <View style={styles.expiryBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setExpiryDetailOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={pick('Tutup detail batas konsumsi', 'Close best-before details')}
          />
          <View style={[styles.expiryModal, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.expiryModalHeader}>
              <View style={styles.expiryModalTitleRow}>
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
                style={[styles.expiryCloseBtn, { backgroundColor: theme.muted }]}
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

            <View style={styles.expiryFreshWrap}>
              <Freshness expiry={donation.expiry_time} />
            </View>

            <Text style={[styles.expiryNote, { color: theme.textSecondary }]}>
              {pick(
                'Pastikan penjemputan dan penyaluran selesai sebelum waktu di atas agar kualitas makanan tetap aman dikonsumsi.',
                'Please complete pickup and distribution before the time above so the food remains fresh and safe.'
              )}
            </Text>
          </View>
        </View>
      </Modal>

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
            {item.icon === 'storefront-outline' && donation.status !== 'cancelled' ? (
              <SpringPressable
                onPress={openChat}
                disabled={busy || !profile?.is_verified}
                scaleTo={0.93}
                accessibilityRole="button"
                style={[
                  styles.inlineChatPill,
                  {
                    backgroundColor: theme.secondary,
                    opacity: busy || !profile?.is_verified ? 0.5 : 1,
                  },
                ]}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={14} color={theme.primary} />
                <Text style={[styles.inlineChatText, { color: theme.primary }]}>
                  {pick('Chat', 'Chat')}
                </Text>
              </SpringPressable>
            ) : null}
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
        {hasLocation ? (
          <>
            <PickupMap latitude={donation.latitude!} longitude={donation.longitude!} title={donation.food_name} />
            <SpringPressable
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${donation.latitude},${donation.longitude}`
                )
              }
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
              'Penyedia belum menambahkan titik peta. Gunakan alamat pengambilan di atas.',
              'The provider has not added a map pin yet. Use the pickup address above.'
            )}
          </Text>
        )}
      </Card>

      {/* Stepper Card */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Ionicons name="git-commit-outline" size={19} color={theme.primary} />
          <Text style={[styles.section, { color: theme.text }]}>
            {pick('Tahap donasi', 'Donation status')}
          </Text>
        </View>
        {donation.status === 'cancelled' ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.urgentSoft }]}>
            <Ionicons name="close-circle" size={18} color={theme.urgentInk} />
            <Text style={[styles.cancelledText, { color: theme.urgentInk }]}>
              {pick('Donasi dibatalkan', 'Donation cancelled')}
            </Text>
          </View>
        ) : (
          <View style={[styles.stepperBox, { backgroundColor: theme.muted }]}>
            {STATUS_STEP_KEYS.map((stepStatus, i) => {
              const reached = i <= currentStep;
              const lineDone = i < currentStep;
              return (
                <View key={stepStatus} style={styles.hStepItem}>
                  <View style={styles.hStepTrackRow}>
                    {i > 0 ? (
                      <View
                        style={[
                          styles.hStepLine,
                          { backgroundColor: reached ? theme.primary : theme.border },
                        ]}
                      />
                    ) : (
                      <View style={styles.hStepSpacer} />
                    )}
                    <View
                      style={[
                        styles.hStepDot,
                        {
                          backgroundColor: reached ? theme.primary : theme.card,
                          borderColor: reached ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      {reached ? (
                        <Ionicons name="checkmark" size={12} color={theme.primaryForeground} />
                      ) : null}
                    </View>
                    {i < STATUS_STEP_KEYS.length - 1 ? (
                      <View
                        style={[
                          styles.hStepLine,
                          { backgroundColor: lineDone ? theme.primary : theme.border },
                        ]}
                      />
                    ) : (
                      <View style={styles.hStepSpacer} />
                    )}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.hStepLabel,
                      { color: reached ? theme.text : theme.textSecondary },
                    ]}
                  >
                    {statusLabel(stepStatus, lang)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      {/* Actions */}
      <View style={styles.actionsGroup}>
        {donation.status === 'available' ? (
          <SpringPressable
            disabled={busy || !claimable}
            scaleTo={0.96}
            haptic="impact"
            onPress={() => setConfirmingClaim(true)}
            accessibilityRole="button"
            style={[
              styles.primaryAction,
              {
                backgroundColor: claimable ? theme.primary : theme.muted,
                opacity: busy ? 0.6 : 1,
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
                  {pick('Klaim donasi', 'Claim donation')}
                </Text>
              </>
            )}
          </SpringPressable>
        ) : null}

        {!canClaimDonation(donation.status, donation.expiry_time, true, now) ? (
          <Text style={[styles.footnote, { color: theme.textSecondary }]}>
            {pick(
              'Donasi ini sudah tidak tersedia untuk diklaim.',
              'This donation is no longer available to claim.'
            )}
          </Text>
        ) : null}

        {profile && !profile.is_verified ? (
          <View style={[styles.cancelledBox, { backgroundColor: theme.soonSoft }]}>
            <Ionicons name="shield-half-outline" size={18} color={theme.soonInk} />
            <Text style={[styles.cancelledText, { color: theme.soonInk, flex: 1 }]}>
              {pick(
                'Akun belum diverifikasi, jadi belum dapat menghubungi penyedia atau mengklaim donasi.',
                'Your account is not verified yet, so you cannot contact providers or claim donations.'
              )}
            </Text>
          </View>
        ) : null}
      </View>

      {donation.status !== 'available' ? (
        <Reviews key={donation.id} ref={refreshReviews} donationId={donation.id} providerId={donation.provider_id} />
      ) : null}

      <ConfirmSheet
        visible={confirmingClaim}
        tone="primary"
        icon="bag-check-outline"
        title={pick('Klaim donasi ini?', 'Claim this donation?')}
        subtitle={`${donation.food_name} · ${donation.quantity.toLocaleString(locale)} ${unitLabel(donation.unit, lang)}`}
        bullets={[
          {
            icon: 'location-outline',
            text: pick(`Lokasi jemput: ${donation.pickup_address}`, `Pickup location: ${donation.pickup_address}`),
          },
          {
            icon: 'alarm-outline',
            text: pick(
              'Pengingat otomatis dipasang sebelum makanan kedaluwarsa.',
              'An automatic reminder will be set before expiry.'
            ),
          },
        ]}
        confirmLabel={pick('Ya, klaim sekarang', 'Yes, claim now')}
        loading={busy}
        onConfirm={claim}
        onClose={() => setConfirmingClaim(false)}
      />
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
  expiryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 12, 24, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  expiryModal: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  expiryModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  expiryModalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  expiryModalTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 17 },
  expiryCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiryInfoPanel: {
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  expiryFullDate: { fontFamily: jakartaFont('bold'), fontSize: 15.5, lineHeight: 22 },
  expiryClockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  expiryClockText: { fontFamily: jakartaFont('extrabold'), fontSize: 18 },
  expiryFreshWrap: { alignItems: 'flex-start' },
  expiryNote: { fontFamily, fontSize: 12.5, lineHeight: 18.5 },

  detailCard: { paddingVertical: 8, gap: 0 },
  freshnessBox: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  infoIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  infoCopy: { flex: 1, gap: 2 },
  infoLabel: { fontFamily, fontSize: 12 },
  infoValue: { fontFamily: jakartaFont('semibold'), fontSize: 14.5, lineHeight: 20 },
  inlineChatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  inlineChatText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { fontFamily: jakartaFont('extrabold'), fontSize: 17, letterSpacing: -0.3 },
  body: { fontFamily, fontSize: 14, lineHeight: 21 },

  stepperBox: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 8, paddingVertical: 11, borderRadius: 14 },
  hStepItem: { flex: 1, alignItems: 'center', gap: 5 },
  hStepTrackRow: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  hStepLine: { flex: 1, height: 2, borderRadius: 1 },
  hStepSpacer: { flex: 1 },
  hStepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hStepLabel: { fontFamily: jakartaFont('bold'), fontSize: 11.5, textAlign: 'center' },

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
