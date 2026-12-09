import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { Card, Screen } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  DONATION_CATEGORIES,
  DONATION_UNITS,
  hoursUntilExpiry,
  STATUS_LABEL,
  type Donation,
  type DonationStatus,
} from '@/lib/donations';
import { supabase } from '@/lib/supabase';

const EXPIRY_PRESETS = [2, 4, 6, 12, 24];
const STATUS_FILTERS: { value: DonationStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'available', label: 'Tersedia' },
  { value: 'claimed', label: 'Diklaim' },
  { value: 'delivered', label: 'Disalurkan' },
  { value: 'cancelled', label: 'Dibatalkan' },
];

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor }> = {
  available: { bg: 'secondary', ink: 'text' },
  claimed: { bg: 'soonSoft', ink: 'soonInk' },
  delivered: { bg: 'muted', ink: 'textSecondary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk' },
};

export default function ProviderDonations() {
  const theme = useTheme();
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;

  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DonationStatus | 'all'>('all');

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<string>(DONATION_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<string>(DONATION_UNITS[0]);
  const [pickupAddress, setPickupAddress] = useState('');
  const [description, setDescription] = useState('');
  const [expiryHours, setExpiryHours] = useState(4);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('donations')
      .select('id, food_name, category, quantity, unit, status, expiry_time, pickup_address, description, created_at')
      .eq('provider_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.warn('Gagal memuat donasi:', error.message);
      return;
    }
    setDonations((data ?? []) as Donation[]);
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

  const confirmCancel = (donation: Donation) => {
    Alert.alert('Batalkan donasi ini?', `"${donation.food_name}" tidak akan muncul lagi untuk mitra.`, [
      { text: 'Kembali', style: 'cancel' },
      { text: 'Batalkan donasi', style: 'destructive', onPress: () => cancelDonation(donation) },
    ]);
  };

  const cancelDonation = async (donation: Donation) => {
    setCancellingId(donation.id);
    try {
      const { data, error } = await supabase.rpc('cancel_donation', { p_donation_id: donation.id } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result && result.success === false) throw new Error(result.error || 'Gagal membatalkan donasi');
      await load();
    } catch (error) {
      Alert.alert('Gagal membatalkan donasi', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCreate = async () => {
    if (!userId) return;

    const amount = Number(quantity);
    if (
      foodName.trim().length < 2 ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      pickupAddress.trim().length < 5
    ) {
      Alert.alert(
        'Data belum lengkap',
        'Isi nama makanan (minimal 2 karakter), jumlah (lebih dari 0), dan alamat pengambilan (minimal 5 karakter).',
      );
      return;
    }

    setSubmitting(true);
    try {
      // shortcut: foto dan koordinat belum diunggah dari mobile; alamat + batas waktu sudah cukup untuk klaim mitra.
      const { error } = await supabase.from('donations').insert({
        provider_id: userId,
        food_name: foodName.trim(),
        category,
        quantity: amount,
        unit,
        expiry_time: new Date(Date.now() + expiryHours * 3_600_000).toISOString(),
        pickup_address: pickupAddress.trim(),
        description: description.trim() || null,
        status: 'available',
      });
      if (error) throw error;

      setFoodName('');
      setQuantity('');
      setPickupAddress('');
      setDescription('');
      setShowForm(false);
      await load();
      await refreshProfile();
      Alert.alert('Donasi dibuat', 'Donasi berhasil dicatat. Anda mendapat +10 poin.');
    } catch (error) {
      Alert.alert('Gagal membuat donasi', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const visibleDonations = donations.filter((donation) => {
    const matchesStatus = statusFilter === 'all' || donation.status === statusFilter;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${donation.food_name} ${donation.category} ${donation.pickup_address}`.toLowerCase().includes(term);
    return matchesStatus && matchesSearch;
  });

  return (
    <Screen
      title="Donasi saya"
      description="Semua makanan yang pernah Anda catat, lengkap dengan sisa waktu dan tahapnya."
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />
      }
    >
      <Pressable
        onPress={() => setShowForm((current) => !current)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.primaryButton,
          { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Ionicons name={showForm ? 'close' : 'add'} size={18} color={theme.primaryForeground} />
        <Text style={[styles.primaryLabel, { color: theme.primaryForeground }]}>
          {showForm ? 'Tutup formulir' : 'Buat donasi'}
        </Text>
      </Pressable>

      {showForm ? (
        <Card>
          <Field label="Nama makanan">
            <TextInput
              value={foodName}
              onChangeText={setFoodName}
              placeholder="Contoh: Nasi rames"
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Nama makanan"
              style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
            />
          </Field>

          <Field label="Kategori">
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chips}>
                {DONATION_CATEGORIES.map((option) => (
                  <Chip
                    key={option}
                    label={option}
                    selected={category === option}
                    onPress={() => setCategory(option)}
                  />
                ))}
              </View>
            </ScrollView>
          </Field>

          <View style={styles.rowFields}>
            <Field label="Jumlah">
              <TextInput
                value={quantity}
                onChangeText={setQuantity}
                placeholder="0"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Jumlah"
                keyboardType="number-pad"
                style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
              />
            </Field>
            <Field label="Satuan">
              <TextInput
                value={unit}
                onChangeText={setUnit}
                placeholder="porsi"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Satuan"
                style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
              />
            </Field>
          </View>

          <Field label="Batas layak konsumsi">
            <View style={styles.chips}>
              {EXPIRY_PRESETS.map((hours) => (
                <Chip
                  key={hours}
                  label={`${hours} jam`}
                  selected={expiryHours === hours}
                  onPress={() => setExpiryHours(hours)}
                />
              ))}
            </View>
          </Field>

          <Field label="Alamat pengambilan">
            <TextInput
              value={pickupAddress}
              onChangeText={setPickupAddress}
              placeholder="Alamat lengkap"
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Alamat pengambilan"
              style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
            />
          </Field>

          <Field label="Catatan (opsional)">
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Contoh: masih hangat"
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Catatan"
              multiline
              style={[styles.input, styles.multiline, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
            />
          </Field>

          <Pressable
            onPress={handleCreate}
            disabled={submitting}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: theme.primary, opacity: submitting ? 0.5 : pressed ? 0.85 : 1 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={theme.primaryForeground} />
            ) : (
              <Text style={[styles.primaryLabel, { color: theme.primaryForeground }]}>Simpan donasi</Text>
            )}
          </Pressable>
        </Card>
      ) : null}

      {!loading && donations.length > 0 ? (
        <>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Cari makanan atau alamat"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Cari donasi"
            style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chips}>
              {STATUS_FILTERS.map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={statusFilter === option.value}
                  onPress={() => setStatusFilter(option.value)}
                />
              ))}
            </View>
          </ScrollView>
        </>
      ) : null}

      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : donations.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Belum ada donasi. Buat donasi pertama Anda dengan tombol di atas.
          </Text>
        </Card>
      ) : visibleDonations.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>Tidak ada donasi yang cocok.</Text>
        </Card>
      ) : (
        visibleDonations.map((donation) => {
          const tone = STATUS_TONE[donation.status];
          const hours = Math.round(hoursUntilExpiry(donation.expiry_time));
          return (
            <Card key={donation.id}>
              <Text style={[styles.donationName, { color: theme.text }]}>{donation.food_name}</Text>
              <Text style={[styles.donationMeta, { color: theme.textSecondary }]}>
                {donation.category} · {donation.quantity} {donation.unit}
              </Text>
              <Text style={[styles.donationMeta, { color: theme.textSecondary }]}>
                {donation.pickup_address}
              </Text>
              <View style={styles.badges}>
                <Text style={[styles.badge, { backgroundColor: theme[tone.bg], color: theme[tone.ink] }]}>
                  {STATUS_LABEL[donation.status]}
                </Text>
                {donation.status === 'available' && hours <= 24 ? (
                  <Text
                    style={[
                      styles.badge,
                      { backgroundColor: theme.urgentSoft, color: theme.urgentInk },
                    ]}
                  >
                    {hours} jam tersisa
                  </Text>
                ) : null}
              </View>
              {donation.status === 'available' ? (
                <Pressable
                  onPress={() => confirmCancel(donation)}
                  disabled={cancellingId === donation.id}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.cancelButton, { borderColor: theme.border, opacity: cancellingId === donation.id ? 0.5 : pressed ? 0.8 : 1 }]}
                >
                  {cancellingId === donation.id ? <ActivityIndicator color={theme.text} /> : <Text style={[styles.cancelLabel, { color: theme.urgentInk }]}>Batalkan donasi</Text>}
                </Pressable>
              ) : null}
            </Card>
          );
        })
      )}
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

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.primary : theme.card,
          borderColor: selected ? theme.primary : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text style={[styles.chipLabel, { color: selected ? theme.primaryForeground : theme.text }]}>
        {label}
      </Text>
    </Pressable>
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
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontFamily,
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    fontFamily,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  rowFields: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  chipLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '600',
  },
  donationName: {
    fontFamily,
    fontSize: 18,
    fontWeight: '700',
  },
  donationMeta: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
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
  cancelButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  cancelLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
  empty: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
});
