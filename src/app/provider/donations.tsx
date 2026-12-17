import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import ExpiryPicker from '@expo/ui/community/datetime-picker';
import { searchFilter } from '@/lib/feature-rules';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Freshness } from '@/components/freshness';
import { Chip, SearchField, TextField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { PickupMap } from '@/components/pickup-map';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { pickImage, uploadImage } from '@/lib/images';
import { useLoad } from '@/hooks/use-load';
import * as Location from 'expo-location';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { fontFamily, jakartaFont, Spacing, type ThemeColor } from '@/constants/theme';
import { Card, cardStyles, ListSkeleton, Screen } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  DONATION_CATEGORIES,
  DONATION_UNITS,
  type Donation,
  type DonationStatus,
} from '@/lib/donations';
import { categoryLabel, statusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

const EXPIRY_PRESETS = [2, 4, 6, 12, 24];
const STATUS_FILTER_VALUES: (DonationStatus | 'all')[] = [
  'all',
  'available',
  'claimed',
  'delivered',
  'cancelled',
];

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  available: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  claimed: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  delivered: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function ProviderDonations() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  return <DonationsList key={status ?? 'all'} status={status} />;
}

function DonationsList({ status }: { status?: string }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const router = useRouter();
  const toast = useToast();
  const { create } = useLocalSearchParams<{ create?: string }>();
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;

  const [showForm, setShowForm] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Donation | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DonationStatus | 'all'>(
    status && Object.hasOwn(STATUS_TONE, status) ? status as DonationStatus : 'all',
  );
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [sort, setSort] = useState<'newest' | 'urgent'>('newest');
  const [page, setPage] = useState(1);

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<string>(DONATION_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<string>(DONATION_UNITS[0]);
  const [pickupAddress, setPickupAddress] = useState('');
  const [description, setDescription] = useState('');
  const [expiryHours, setExpiryHours] = useState(4);
  const [customExpiry, setCustomExpiry] = useState<Date | null>(null);
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof pickImage>>>(null);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);

  useFocusEffect(useCallback(() => {
    if (create !== 'true') return;
    setShowForm(true);
    router.setParams({ create: undefined });
  }, [create, router]));

  const { data, loading, refreshing, error: loadError, refresh: load } = useLoad(useCallback(async (signal: AbortSignal) => {
    if (!userId) throw new Error(pick('Silakan masuk.', 'Please sign in.'));
    let query = supabase
      .from('donations')
      .select('id, food_name, category, quantity, unit, status, expiry_time, pickup_address, description, created_at, image_url', { count: 'exact' })
      .eq('provider_id', userId)
      .order(sort === 'urgent' ? 'expiry_time' : 'created_at', { ascending: sort === 'urgent' }).order('id')
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (categoryFilter !== 'Semua') query = query.eq('category', categoryFilter);
    if (search.trim()) query = query.or(searchFilter(['food_name', 'category', 'pickup_address'], search));
    const { data, error, count } = await query.abortSignal(signal);
    if (error) throw new Error(error.message);
    return { rows: (data ?? []) as Donation[], total: count ?? 0 };
  }, [page, userId, statusFilter, categoryFilter, sort, search, pick]), { rows: [] as Donation[], total: 0 });
  const donations = data.rows;
  const totalCount = data.total;

  const cancelDonation = async (donation: Donation) => {
    if (cancellingId) return;
    setCancellingId(donation.id);
    try {
      const { data, error } = await supabase.rpc('cancel_donation', { p_donation_id: donation.id } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result && result.success === false) {
        throw new Error(result.error || pick('Gagal membatalkan donasi', 'Failed to cancel donation'));
      }
      setCancelTarget(null);
      await load();
      toast.show({
        title: pick('Donasi dibatalkan', 'Donation cancelled'),
        message: pick(
          `"${donation.food_name}" tidak lagi tampil untuk mitra.`,
          `"${donation.food_name}" is no longer visible to partners.`
        ),
        tone: 'info',
      });
    } catch (error) {
      Alert.alert(
        pick('Gagal membatalkan donasi', 'Failed to cancel donation'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleCreate = async () => {
    if (!userId || submitting || pickingPhoto) return;
    const expiry = customExpiry ?? new Date(Date.now() + expiryHours * 3_600_000);
    if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now() || !DONATION_UNITS.includes(unit as typeof DONATION_UNITS[number])) {
      Alert.alert(
        pick('Data tidak valid', 'Invalid data'),
        pick('Pilih satuan dan waktu kelayakan di masa mendatang.', 'Choose a valid unit and a future best-before time.')
      );
      return;
    }

    const amount = Number(quantity);
    if (
      foodName.trim().length < 2 ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      pickupAddress.trim().length < 5
    ) {
      Alert.alert(
        pick('Data belum lengkap', 'Incomplete details'),
        pick(
          'Isi nama makanan (minimal 2 karakter), jumlah (lebih dari 0), dan alamat pengambilan (minimal 5 karakter).',
          'Enter food name (at least 2 characters), quantity (greater than 0), and pickup address (at least 5 characters).'
        ),
      );
      return;
    }

    setSubmitting(true);
    let uploadedPath: string | null = null;
    try {
      let imageUrl: string | null = null;
      if (photo) {
        const uploaded = await uploadImage(photo, userId);
        uploadedPath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const { error } = await supabase.from('donations').insert({
        provider_id: userId,
        food_name: foodName.trim(),
        category,
        quantity: amount,
        unit,
        expiry_time: expiry.toISOString(),
        pickup_address: pickupAddress.trim(),
        description: description.trim() || null,
        image_url: imageUrl,
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        status: 'available',
      });
      if (error) throw error;
      uploadedPath = null;

      setFoodName('');
      setQuantity('');
      setPickupAddress('');
      setDescription('');
      setPhoto(null);
      setCoordinates(null);
      setCustomExpiry(null);
      setExpiryHours(4);
      setShowForm(false);
      await load();
      await refreshProfile().catch(() => {});
      toast.show({
        title: pick('Donasi berhasil dibuat', 'Donation created'),
        message: pick(
          '+10 poin akan masuk otomatis setelah donasi selesai disalurkan.',
          '+10 points will be credited automatically once delivered.'
        ),
      });
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from('donation-images').remove([uploadedPath]);
        if (cleanupError) console.warn('Gagal membersihkan foto donasi:', cleanupError.message);
      }
      Alert.alert(
        pick('Gagal membuat donasi', 'Failed to create donation'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const choosePhoto = async (source: 'library' | 'camera') => {
    if (pickingPhoto || submitting) return;
    setPickingPhoto(true);
    try {
      const selected = await pickImage(source);
      if (selected) setPhoto(selected);
    } catch (cause) {
      Alert.alert(
        pick('Foto tidak valid', 'Invalid photo'),
        cause instanceof Error ? cause.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setPickingPhoto(false);
    }
  };

  const fillAddressFromCoords = async (coords: { latitude: number; longitude: number }) => {
    if (pickupAddress.trim().length > 0) return;
    try {
      const [place] = await Location.reverseGeocodeAsync(coords);
      if (!place) return;
      const parts = [place.street, place.district, place.city ?? place.subregion, place.region].filter(Boolean);
      if (parts.length > 0) setPickupAddress(parts.join(', '));
    } catch {
      // Abaikan jika reverse geocode gagal; koordinat tetap tersimpan.
    }
  };

  const geocodeFromAddress = async () => {
    const query = pickupAddress.trim();
    if (query.length < 3) {
      Alert.alert(
        pick('Alamat terlalu singkat', 'Address too short'),
        pick(
          'Isi alamat pengambilan terlebih dahulu (minimal 3 karakter) untuk mencari titik peta.',
          'Enter the pickup address first (at least 3 characters) to find the map pin.'
        )
      );
      return;
    }
    setGettingLocation(true);
    try {
      const results = await Location.geocodeAsync(query);
      const first = results[0];
      if (!first) {
        Alert.alert(
          pick('Lokasi tidak ditemukan', 'Location not found'),
          pick(
            'Coba tulis alamat lebih lengkap (nama jalan dan kota).',
            'Try entering a more complete address (street name and city).'
          )
        );
        return;
      }
      setCoordinates({ latitude: first.latitude, longitude: first.longitude });
    } catch (error) {
      Alert.alert(
        pick('Gagal mencari alamat', 'Address lookup failed'),
        error instanceof Error
          ? error.message
          : pick(
              'Pastikan perangkat terhubung ke internet lalu coba lagi.',
              'Make sure your device is connected to the internet and try again.'
            ),
      );
    } finally {
      setGettingLocation(false);
    }
  };

  const captureLocation = async () => {
    setGettingLocation(true);
    try {
      const enabled = await Location.hasServicesEnabledAsync();
      if (!enabled) {
        Alert.alert(
          pick('Layanan lokasi mati', 'Location services disabled'),
          pick(
            'Aktifkan Layanan Lokasi di Pengaturan perangkat, atau gunakan tombol "Cari titik dari alamat".',
            'Enable Location Services in device Settings, or use the "Find pin from address" button.'
          ),
          [
            { text: pick('Batal', 'Cancel'), style: 'cancel' },
            { text: pick('Buka Pengaturan', 'Open Settings'), onPress: () => void Linking.openSettings() },
          ],
        );
        return;
      }

      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted' && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (permission.status !== 'granted') {
        if (!permission.canAskAgain) {
          Alert.alert(
            pick('Izin lokasi ditolak', 'Location permission denied'),
            pick(
              'Aktifkan akses lokasi untuk SisaBaik di Pengaturan perangkat.',
              'Enable location access for SisaBaik in device Settings.'
            ),
            [
              { text: pick('Tutup', 'Close'), style: 'cancel' },
              { text: pick('Buka Pengaturan', 'Open Settings'), onPress: () => void Linking.openSettings() },
            ],
          );
        } else {
          Alert.alert(
            pick('Izin lokasi diperlukan', 'Location permission required'),
            pick(
              'Izinkan akses lokasi untuk mengambil titik penjemputan.',
              'Allow location access to capture the pickup pin.'
            )
          );
        }
        return;
      }

      const withTimeout = <T,>(promise: Promise<T>, ms: number) =>
        new Promise<T>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('TIMEOUT')), ms);
          promise.then(
            (val) => { clearTimeout(timer); resolve(val); },
            (err) => { clearTimeout(timer); reject(err); },
          );
        });

      let coords: { latitude: number; longitude: number } | null = null;
      try {
        const current = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
            mayShowUserSettingsDialog: true,
          }),
          10_000,
        );
        coords = { latitude: current.coords.latitude, longitude: current.coords.longitude };
      } catch {
        const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 600_000 }).catch(() => null);
        if (lastKnown) {
          coords = { latitude: lastKnown.coords.latitude, longitude: lastKnown.coords.longitude };
        }
      }

      if (coords) {
        setCoordinates(coords);
        await fillAddressFromCoords(coords);
        return;
      }

      if (pickupAddress.trim().length >= 3) {
        const geocoded = await Location.geocodeAsync(pickupAddress.trim()).catch(() => []);
        if (geocoded[0]) {
          setCoordinates({ latitude: geocoded[0].latitude, longitude: geocoded[0].longitude });
          return;
        }
      }

      Alert.alert(
        pick('Sinyal GPS belum tersedia', 'GPS signal unavailable'),
        pick(
          'Tidak bisa membaca koordinat GPS saat ini. Jika memakai iOS Simulator, pilih Features → Location → Apple/Custom Location, atau isi alamat lalu tekan "Cari titik dari alamat".',
          'Unable to read GPS coordinates right now. On iOS Simulator, choose Features → Location → Apple/Custom Location, or enter the address and tap "Find pin from address".'
        ),
      );
    } catch (error) {
      Alert.alert(
        pick('Lokasi belum tersedia', 'Location unavailable'),
        error instanceof Error
          ? error.message
          : pick(
              'Tidak bisa mendapatkan lokasi saat ini. Coba lagi atau cari titik dari alamat.',
              'Unable to get your current location. Try again or find the pin from your address.'
            ),
      );
    } finally {
      setGettingLocation(false);
    }
  };

  const visibleDonations = (loading && !refreshing) || loadError ? [] : donations;
  const activeFilterCount = (categoryFilter !== 'Semua' ? 1 : 0) + (sort !== 'newest' ? 1 : 0);
  const resetExtraFilters = () => {
    setCategoryFilter('Semua');
    setSort('newest');
    setPage(1);
  };

  const controls = (
    <>
      {!showForm && loadError ? (
        <Text accessibilityRole="alert" style={{ color: theme.urgentInk }}>{loadError}</Text>
      ) : null}
      <SpringPressable
        onPress={() => setShowForm((current) => !current)}
        scaleTo={0.96}
        haptic={showForm ? 'selection' : 'impact'}
        accessibilityRole="button"
        style={
          showForm
            ? [
                styles.backToListButton,
                { borderColor: theme.border, backgroundColor: theme.card },
              ]
            : [
                styles.primaryButton,
                { backgroundColor: theme.primary },
              ]
        }
      >
        <Ionicons
          name={showForm ? 'arrow-back' : 'add'}
          size={18}
          color={showForm ? theme.text : theme.primaryForeground}
        />
        <Text
          style={[
            showForm ? styles.secondaryLabel : styles.primaryLabel,
            { color: showForm ? theme.text : theme.primaryForeground },
          ]}
        >
          {showForm ? pick('Kembali ke daftar donasi', 'Back to donations') : pick('Buat donasi', 'Create donation')}
        </Text>
      </SpringPressable>

      {showForm ? (
        <View style={styles.formSections}>
          {/* Section 1: Info Makanan */}
          <Card style={styles.formCard}>
            <View style={styles.formSectionHead}>
              <View style={[styles.formStepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.formStepText, { color: theme.primary }]}>1</Text>
              </View>
              <Text style={[styles.formSectionTitle, { color: theme.text }]}>
                {pick('Informasi makanan', 'Food details')}
              </Text>
            </View>

            <TextField
              label={pick('Nama makanan', 'Food name')}
              value={foodName}
              onChangeText={setFoodName}
              placeholder={pick('Contoh: Nasi rames', 'e.g. Mixed rice box')}
            />

            <Field label={pick('Kategori', 'Category')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chips}>
                  {DONATION_CATEGORIES.map((option) => (
                    <Chip
                      key={option}
                      label={categoryLabel(option, lang)}
                      selected={category === option}
                      onPress={() => setCategory(option)}
                    />
                  ))}
                </View>
              </ScrollView>
            </Field>

            <TextField
              label={pick('Jumlah', 'Quantity')}
              value={quantity}
              onChangeText={setQuantity}
              placeholder={pick('Contoh: 20', 'e.g. 20')}
              keyboardType="number-pad"
            />

            <Field label={pick('Satuan', 'Unit')}>
              <View style={styles.chips}>
                {DONATION_UNITS.map(value => (
                  <Chip
                    key={value}
                    label={unitLabel(value, lang)}
                    selected={unit === value}
                    onPress={() => setUnit(value)}
                  />
                ))}
              </View>
            </Field>

            <TextField
              label={pick('Catatan kondisi (opsional)', 'Condition notes (optional)')}
              value={description}
              onChangeText={setDescription}
              placeholder={pick('Contoh: masih hangat, dikemas rapi', 'e.g. still warm, neatly packed')}
              multiline
            />
          </Card>

          {/* Section 2: Batas Waktu & Foto */}
          <Card style={styles.formCard}>
            <View style={styles.formSectionHead}>
              <View style={[styles.formStepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.formStepText, { color: theme.primary }]}>2</Text>
              </View>
              <Text style={[styles.formSectionTitle, { color: theme.text }]}>
                {pick('Batas waktu & foto', 'Expiry & photo')}
              </Text>
            </View>

            <Field label={pick('Batas layak konsumsi', 'Best before')}>
              <View style={styles.chips}>
                {EXPIRY_PRESETS.map((hours) => (
                  <Chip
                    key={hours}
                    label={pick(`${hours} jam`, `${hours} hrs`)}
                    selected={!customExpiry && expiryHours === hours}
                    onPress={() => { setExpiryHours(hours); setCustomExpiry(null); }}
                  />
                ))}
              </View>
              <SpringPressable
                accessibilityRole="button"
                scaleTo={0.94}
                onPress={() => setCustomExpiry(new Date(Date.now() + expiryHours * 3_600_000))}
                style={styles.customExpiryBtn}
              >
                <Ionicons name="calendar-outline" size={16} color={theme.primary} />
                <Text style={[styles.customExpiryText, { color: theme.primary }]}>
                  {pick('Pilih tanggal dan jam sendiri', 'Pick custom date & time')}
                </Text>
              </SpringPressable>
              {customExpiry ? (
                <ExpiryPicker
                  value={customExpiry}
                  minimumDate={new Date()}
                  mode="datetime"
                  presentation="inline"
                  onValueChange={(_, value) => setCustomExpiry(value)}
                />
              ) : null}
            </Field>

            <Field label={pick('Foto donasi (opsional)', 'Donation photo (optional)')}>
              {photo ? (
                <View style={styles.photoPreviewWrap}>
                  <Image source={{ uri: photo.uri }} contentFit="cover" style={styles.photoPreview} />
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel={pick('Hapus foto', 'Remove photo')}
                    scaleTo={0.93}
                    disabled={submitting || pickingPhoto}
                    onPress={() => setPhoto(null)}
                    style={[styles.removePhotoPill, { backgroundColor: theme.urgentSoft }]}
                  >
                    <Ionicons name="trash-outline" size={14} color={theme.urgentInk} />
                    <Text style={[styles.removePhotoText, { color: theme.urgentInk }]}>
                      {pick('Hapus foto', 'Remove photo')}
                    </Text>
                  </SpringPressable>
                </View>
              ) : null}
              <View style={styles.photoButtonsRow}>
                <SpringPressable
                  onPress={() => choosePhoto('library')}
                  disabled={pickingPhoto || submitting}
                  scaleTo={0.96}
                  accessibilityRole="button"
                  style={[
                    styles.photoActionBtn,
                    { borderColor: theme.border, backgroundColor: theme.muted },
                  ]}
                >
                  <Ionicons name="images-outline" size={18} color={theme.primary} />
                  <Text style={[styles.secondaryLabel, { color: theme.text }]}>
                    {photo ? pick('Ganti foto', 'Change photo') : pick('Galeri', 'Gallery')}
                  </Text>
                </SpringPressable>
                <SpringPressable
                  accessibilityRole="button"
                  scaleTo={0.96}
                  disabled={pickingPhoto || submitting}
                  onPress={() => choosePhoto('camera')}
                  style={[
                    styles.photoActionBtn,
                    { borderColor: theme.border, backgroundColor: theme.muted },
                  ]}
                >
                  <Ionicons name="camera-outline" size={18} color={theme.primary} />
                  <Text style={[styles.secondaryLabel, { color: theme.text }]}>
                    {pick('Kamera', 'Camera')}
                  </Text>
                </SpringPressable>
              </View>
              {pickingPhoto ? <ActivityIndicator color={theme.primary} /> : null}
            </Field>
          </Card>

          {/* Section 3: Lokasi Pengambilan */}
          <Card style={styles.formCard}>
            <View style={styles.formSectionHead}>
              <View style={[styles.formStepBadge, { backgroundColor: theme.secondary }]}>
                <Text style={[styles.formStepText, { color: theme.primary }]}>3</Text>
              </View>
              <Text style={[styles.formSectionTitle, { color: theme.text }]}>
                {pick('Lokasi pengambilan', 'Pickup location')}
              </Text>
            </View>

            <TextField
              label={pick('Alamat pengambilan', 'Pickup address')}
              value={pickupAddress}
              onChangeText={setPickupAddress}
              placeholder={pick('Alamat lengkap', 'Full address')}
              multiline
            />

            <Field label={pick('Titik peta (opsional)', 'Map pin (optional)')}>
              <View style={styles.locationActions}>
                <SpringPressable
                  onPress={captureLocation}
                  disabled={gettingLocation}
                  scaleTo={0.96}
                  accessibilityRole="button"
                  style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.muted, opacity: gettingLocation ? 0.5 : 1 }]}
                >
                  {gettingLocation ? <ActivityIndicator color={theme.primary} size="small" /> : (
                    <View style={styles.buttonRow}>
                      <Ionicons name="locate-outline" size={17} color={theme.primary} />
                      <Text style={[styles.secondaryLabel, { color: theme.text }]}>
                        {coordinates
                          ? pick('Perbarui dari GPS', 'Update from GPS')
                          : pick('Gunakan lokasi saat ini', 'Use current location')}
                      </Text>
                    </View>
                  )}
                </SpringPressable>
                <SpringPressable
                  onPress={geocodeFromAddress}
                  disabled={gettingLocation}
                  scaleTo={0.96}
                  accessibilityRole="button"
                  style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.muted, opacity: gettingLocation ? 0.5 : 1 }]}
                >
                  <View style={styles.buttonRow}>
                    <Ionicons name="map-outline" size={17} color={theme.primary} />
                    <Text style={[styles.secondaryLabel, { color: theme.text }]}>
                      {pick('Cari titik dari alamat', 'Find pin from address')}
                    </Text>
                  </View>
                </SpringPressable>
              </View>
              {coordinates ? (
                <View style={styles.coordsPreview}>
                  <PickupMap latitude={coordinates.latitude} longitude={coordinates.longitude} />
                  <View style={styles.coordsFooter}>
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>
                      {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
                    </Text>
                    <SpringPressable accessibilityRole="button" scaleTo={0.92} onPress={() => setCoordinates(null)} style={{ paddingVertical: 6 }}>
                      <Text style={{ color: theme.urgentInk, fontFamily: jakartaFont('bold'), fontSize: 13 }}>
                        {pick('Hapus lokasi', 'Remove location')}
                      </Text>
                    </SpringPressable>
                  </View>
                </View>
              ) : null}
            </Field>
          </Card>

          <SpringPressable
            onPress={handleCreate}
            disabled={submitting || pickingPhoto}
            scaleTo={0.96}
            haptic="impact"
            accessibilityRole="button"
            style={[
              styles.primaryButton,
              { backgroundColor: theme.primary, opacity: submitting ? 0.5 : 1 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={theme.primaryForeground} />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color={theme.primaryForeground} />
                <Text style={[styles.primaryLabel, { color: theme.primaryForeground }]}>
                  {pick('Simpan donasi', 'Save donation')}
                </Text>
              </>
            )}
          </SpringPressable>
        </View>
      ) : null}

      {!showForm ? (
        <>
          <View style={styles.searchRow}>
            <View style={styles.searchFlex}>
              <SearchField
                label={pick('Cari donasi', 'Search donations')}
                value={search}
                onSearch={value => { setSearch(value); setPage(1); }}
                placeholder={pick('Cari makanan atau alamat...', 'Search food or address...')}
              />
            </View>
            <SpringPressable
              onPress={() => setShowFilters(open => !open)}
              scaleTo={0.92}
              accessibilityRole="button"
              accessibilityLabel={pick(
                `Filter kategori dan urutan${activeFilterCount ? `, ${activeFilterCount} aktif` : ''}`,
                `Category and sort filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`
              )}
              accessibilityState={{ expanded: showFilters }}
              style={[
                styles.filterToggle,
                {
                  backgroundColor: showFilters || activeFilterCount > 0 ? theme.secondary : theme.card,
                  borderColor: showFilters || activeFilterCount > 0 ? theme.primary : theme.input,
                },
              ]}
            >
              <Ionicons
                name="options-outline"
                size={20}
                color={showFilters || activeFilterCount > 0 ? theme.primary : theme.text}
              />
              {activeFilterCount > 0 ? (
                <View style={[styles.filterBadge, { backgroundColor: theme.primary }]}>
                  <Text style={[styles.filterBadgeText, { color: theme.primaryForeground }]}>
                    {activeFilterCount}
                  </Text>
                </View>
              ) : null}
            </SpringPressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusRow}
          >
            {STATUS_FILTER_VALUES.map(value => {
              const selected = statusFilter === value;
              const dotColor = value === 'all' ? undefined : theme[STATUS_TONE[value].dot];
              return (
                <SpringPressable
                  key={value}
                  onPress={() => { setStatusFilter(value); setPage(1); }}
                  scaleTo={0.94}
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
                    {value === 'all' ? pick('Semua', 'All') : statusLabel(value, lang)}
                  </Text>
                </SpringPressable>
              );
            })}
          </ScrollView>

          {showFilters ? (
            <View style={[styles.filterPanel, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.filterHeader}>
                <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
                  {pick('KATEGORI MAKANAN', 'FOOD CATEGORY')}
                </Text>
                {activeFilterCount > 0 ? (
                  <SpringPressable onPress={resetExtraFilters} scaleTo={0.92} accessibilityRole="button">
                    <Text style={[styles.resetText, { color: theme.primary }]}>
                      {pick('Reset', 'Reset')}
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>
              <View style={styles.chips}>
                {['Semua', ...DONATION_CATEGORIES].map(value => (
                  <Chip
                    key={value}
                    label={value === 'Semua' ? pick('Semua', 'All') : categoryLabel(value, lang)}
                    selected={categoryFilter === value}
                    onPress={() => { setCategoryFilter(value); setPage(1); }}
                  />
                ))}
              </View>

              <View style={[styles.filterDivider, { backgroundColor: theme.border }]} />

              <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
                {pick('URUTKAN', 'SORT BY')}
              </Text>
              <View style={[styles.sortSegment, { backgroundColor: theme.muted, borderColor: theme.border }]}>
                {(
                  [
                    { value: 'newest', label: pick('Terbaru', 'Newest'), icon: 'time-outline' },
                    { value: 'urgent', label: pick('Paling mendesak', 'Most urgent'), icon: 'flame-outline' },
                  ] as const
                ).map(item => {
                  const active = sort === item.value;
                  return (
                    <SpringPressable
                      key={item.value}
                      onPress={() => { setSort(item.value); setPage(1); }}
                      scaleTo={0.94}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.sortOption,
                        active && { backgroundColor: theme.card },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={15}
                        color={active ? theme.primary : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.sortOptionText,
                          { color: active ? theme.primary : theme.textSecondary },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {!showFilters && activeFilterCount > 0 ? (
            <View style={styles.activeFiltersBar}>
              {categoryFilter !== 'Semua' ? (
                <SpringPressable
                  onPress={() => { setCategoryFilter('Semua'); setPage(1); }}
                  scaleTo={0.93}
                  accessibilityRole="button"
                  style={[styles.activeTag, { backgroundColor: theme.secondary }]}
                >
                  <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
                    {pick(
                      `Kategori: ${categoryLabel(categoryFilter, lang)}`,
                      `Category: ${categoryLabel(categoryFilter, lang)}`
                    )}
                  </Text>
                  <Ionicons name="close" size={14} color={theme.secondaryForeground} />
                </SpringPressable>
              ) : null}
              {sort !== 'newest' ? (
                <SpringPressable
                  onPress={() => { setSort('newest'); setPage(1); }}
                  scaleTo={0.93}
                  accessibilityRole="button"
                  style={[styles.activeTag, { backgroundColor: theme.soonSoft }]}
                >
                  <Text style={[styles.activeTagText, { color: theme.soonInk }]}>
                    {pick('Urutkan: Paling mendesak', 'Sort: Most urgent')}
                  </Text>
                  <Ionicons name="close" size={14} color={theme.soonInk} />
                </SpringPressable>
              ) : null}
            </View>
          ) : null}

          {!loading && !loadError && totalCount > 0 ? (
            <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
              {pick(
                `Menampilkan ${visibleDonations.length.toLocaleString(locale)} dari ${totalCount.toLocaleString(locale)} donasi`,
                `Showing ${visibleDonations.length.toLocaleString(locale)} of ${totalCount.toLocaleString(locale)} donations`
              )}
            </Text>
          ) : null}

          {loading && !refreshing ? (
            <ListSkeleton />
          ) : loadError ? null : totalCount === 0 ? (
            <Card>
              <View style={styles.emptyBox}>
                <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
                  <Ionicons name="basket-outline" size={26} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {search || categoryFilter !== 'Semua' || statusFilter !== 'all'
                    ? pick('Tidak ada donasi yang cocok', 'No matching donations')
                    : pick('Belum ada donasi', 'No donations yet')}
                </Text>
                <Text style={[styles.empty, { color: theme.textSecondary }]}>
                  {search || categoryFilter !== 'Semua' || statusFilter !== 'all'
                    ? pick(
                        'Coba kata kunci lain atau ubah filter status dan kategori.',
                        'Try another keyword or adjust the status and category filters.'
                      )
                    : pick(
                        'Buat donasi pertama Anda dengan tombol di atas.',
                        'Create your first donation using the button above.'
                      )}
                </Text>
              </View>
            </Card>
          ) : visibleDonations.length === 0 ? (
            <Card>
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                {pick('Tidak ada donasi yang cocok.', 'No matching donations.')}
              </Text>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
  return (
    <Screen
      title={showForm ? pick('Buat donasi', 'Create donation') : pick('Donasi saya', 'My donations')}
      description={
        showForm
          ? pick(
              'Lengkapi detail makanan yang ingin Anda bagikan.',
              'Fill in the details of the food you want to share.'
            )
          : pick(
              'Kelola stok makanan yang Anda bagikan beserta statusnya.',
              'Manage the food surplus you share and track its status.'
            )
      }
      refreshControl={
        showForm
          ? undefined
          : <RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />
      }
      list={
        showForm
          ? undefined
          : {
              data: visibleDonations,
              renderItem: ({ item: donation }) => {
                const tone = STATUS_TONE[donation.status];
                return (
                  <Card key={donation.id} style={styles.donationCard}>
                    <SpringPressable
                      onPress={() => router.push(`/provider/donation/${donation.id}`)}
                      haptic
                      scaleTo={0.98}
                      accessibilityLabel={pick(
                        `Lihat detail donasi ${donation.food_name}`,
                        `View donation details for ${donation.food_name}`
                      )}
                      style={styles.cardTopRow}
                    >
                      {donation.image_url ? (
                        <Image
                          source={donation.image_url}
                          cachePolicy="memory-disk"
                          contentFit="cover"
                          style={styles.cardThumb}
                        />
                      ) : (
                        <View style={[styles.cardThumbPlaceholder, { backgroundColor: theme.secondary }]}>
                          <Ionicons name="restaurant-outline" size={26} color={theme.primary} />
                        </View>
                      )}

                      <View style={styles.cardInfo}>
                        <View style={styles.cardTitleRow}>
                          <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>
                            {donation.food_name}
                          </Text>
                          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
                        </View>

                        <View style={styles.cardPillsRow}>
                          <View style={[styles.statusPill, { backgroundColor: theme[tone.bg] }]}>
                            <View style={[styles.statusPillDot, { backgroundColor: theme[tone.dot] }]} />
                            <Text style={[styles.statusPillText, { color: theme[tone.ink] }]}>
                              {statusLabel(donation.status, lang)}
                            </Text>
                          </View>
                          <View style={[styles.infoPill, { backgroundColor: theme.muted }]}>
                            <Text style={[styles.infoPillText, { color: theme.textSecondary }]}>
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
                          <Text style={[styles.addressText, { color: theme.textSecondary }]} numberOfLines={1}>
                            {donation.pickup_address}
                          </Text>
                        </View>
                      </View>
                    </SpringPressable>

                    {donation.status === 'available' ? (
                      <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
                        <Freshness expiry={donation.expiry_time} />
                        <SpringPressable
                          onPress={() => setCancelTarget(donation)}
                          disabled={cancellingId === donation.id}
                          scaleTo={0.96}
                          accessibilityRole="button"
                          style={[
                            styles.cancelButton,
                            {
                              borderColor: theme.urgentSoft,
                              backgroundColor: theme.urgentSoft,
                              opacity: cancellingId === donation.id ? 0.5 : 1,
                            },
                          ]}
                        >
                          {cancellingId === donation.id ? (
                            <ActivityIndicator color={theme.urgentInk} size="small" />
                          ) : (
                            <>
                              <Ionicons name="close-circle-outline" size={16} color={theme.urgentInk} />
                              <Text style={[styles.cancelLabel, { color: theme.urgentInk }]}>
                                {pick('Batalkan donasi', 'Cancel donation')}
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
                ? <Pagination page={page} size={PAGE_SIZE} total={totalCount} onChange={setPage} /> : undefined,
            }
      }
    >
      {controls}

      <ConfirmSheet
        visible={cancelTarget !== null}
        tone="danger"
        icon="warning-outline"
        title={pick('Batalkan donasi ini?', 'Cancel this donation?')}
        subtitle={
          cancelTarget
            ? `${cancelTarget.food_name} · ${cancelTarget.quantity.toLocaleString(locale)} ${unitLabel(cancelTarget.unit, lang)}`
            : undefined
        }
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
        loading={cancellingId !== null}
        onConfirm={() => {
          if (cancelTarget) void cancelDonation(cancelTarget);
        }}
        onClose={() => setCancelTarget(null)}
      />
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: 999,
    paddingVertical: Spacing.three,
  },
  primaryLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 16,
  },
  backToListButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
    minHeight: 46,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  field: {
    gap: Spacing.two,
  },
  formSections: {
    gap: 14,
  },
  formCard: {
    gap: 14,
  },
  formSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  formStepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formStepText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 13,
  },
  formSectionTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
    letterSpacing: -0.3,
  },
  customExpiryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  customExpiryText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },
  photoPreviewWrap: {
    gap: 8,
  },
  removePhotoPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  removePhotoText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  photoButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  label: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchFlex: {
    flex: 1,
  },
  filterToggle: {
    width: 48,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 10.5,
    lineHeight: 13,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusTabDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusTabLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
  },
  filterPanel: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterSectionTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11,
    letterSpacing: 0.7,
  },
  resetText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  filterDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
  sortSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  sortOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  sortOptionText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
  },
  activeFiltersBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  activeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeTagText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  resultMeta: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
    marginBottom: -4,
  },
  ...cardStyles,
  donationCard: {
    padding: 15,
    gap: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  cardThumb: {
    width: 72,
    height: 72,
    borderRadius: 16,
  },
  cardThumbPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardName: {
    flex: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 16,
    letterSpacing: -0.3,
  },
  cardPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },
  infoPill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  infoPillText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 11.5,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addressText: {
    flex: 1,
    fontFamily,
    fontSize: 12.5,
  },
  cardFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  cancelButton: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  cancelLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
  },
  secondaryButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
    textAlign: 'center',
  },
  locationActions: {
    gap: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  coordsPreview: {
    gap: 8,
    marginTop: 4,
  },
  coordsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  photoPreview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
  },
  empty: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

const PAGE_SIZE = 10;
