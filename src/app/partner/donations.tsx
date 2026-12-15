import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { Chip as FilterChip, SearchField } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { DONATION_CATEGORIES } from '@/lib/donations';
import { canClaimDonation, searchFilter } from '@/lib/feature-rules';
import { supabase } from '@/lib/supabase';

type AvailableDonation = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_time: string;
  pickup_address: string;
  image_url: string | null;
  profiles: { organization_name: string } | null;
};

export default function PartnerDonations() {
  const theme = useTheme();
  const toast = useToast();
  const { profile } = useAuth();

  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimTarget, setClaimTarget] = useState<AvailableDonation | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [sort, setSort] = useState<'urgent' | 'newest'>('urgent');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const router = useRouter();

  const { data, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('donations')
          .select(
            'id, food_name, category, quantity, unit, expiry_time, pickup_address, image_url, profiles!donations_provider_id_fkey(organization_name), matching_provider:profiles!donations_provider_id_fkey()',
            { count: 'exact' }
          )
          .eq('status', 'available')
          .gt('expiry_time', new Date().toISOString())
          .order(sort === 'urgent' ? 'expiry_time' : 'created_at', { ascending: sort === 'urgent' })
          .order('id')
          .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
        if (category !== 'Semua') query = query.eq('category', category);
        if (search) {
          query = query
            .or(searchFilter(['organization_name'], search), { referencedTable: 'matching_provider' })
            .or(`${searchFilter(['food_name', 'pickup_address'], search)},matching_provider.not.is.null`);
        }
        const { data, error, count } = await query.abortSignal(signal);
        if (error) throw new Error(error.message);
        return { rows: (data ?? []) as unknown as AvailableDonation[], total: count ?? 0 };
      },
      [page, category, sort, search]
    ),
    { rows: [] as AvailableDonation[], total: 0 }
  );

  const visibleDonations = (loading && !refreshing) || loadError ? [] : data.rows;
  const totalCount = data.total;
  const activeFilterCount = (category !== 'Semua' ? 1 : 0) + (sort !== 'urgent' ? 1 : 0);

  const resetFilters = () => {
    setCategory('Semua');
    setSort('urgent');
    setPage(1);
  };

  const claim = async (donation: AvailableDonation) => {
    if (claimingId || !canClaimDonation('available', donation.expiry_time, !!profile?.is_verified)) {
      Alert.alert('Donasi belum dapat diklaim', 'Pastikan akun terverifikasi dan donasi belum kedaluwarsa.');
      return;
    }
    setClaimingId(donation.id);
    try {
      const { data, error } = await supabase.rpc('claim_donation', {
        p_donation_id: donation.id,
      });
      const result = data as { success: boolean; error?: string } | null;
      if (error) throw error;
      if (!result?.success) throw new Error(result?.error ?? 'Gagal mengklaim donasi');

      setClaimTarget(null);
      toast.show({ title: 'Donasi berhasil diklaim', message: 'Pantau penjemputannya di menu Pesanan saya.' });
      router.push('/partner/orders');
    } catch (error) {
      Alert.alert('Gagal mengklaim', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setClaimingId(null);
    }
  };

  const openChat = async (donationId: string) => {
    setChatId(donationId);
    try {
      const { data: threadId, error } = await supabase.rpc('get_or_create_donation_chat', {
        p_donation_id: donationId,
      } as never);
      if (error) throw error;
      router.push(`/partner/messages?thread=${encodeURIComponent(String(threadId))}`);
    } catch (error) {
      Alert.alert('Chat belum bisa dibuka', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setChatId(null);
    }
  };

  const filters = (
    <>
      {profile && !profile.is_verified ? (
        <View style={[styles.noticeBanner, { backgroundColor: theme.soonSoft, borderColor: theme.soon }]}>
          <View style={[styles.noticeIcon, { backgroundColor: theme.card }]}>
            <Ionicons name="shield-half-outline" size={20} color={theme.soonInk} />
          </View>
          <View style={styles.noticeCopy}>
            <Text style={[styles.noticeTitle, { color: theme.soonInk }]}>Akun belum diverifikasi</Text>
            <Text style={[styles.notice, { color: theme.soonInk }]}>
              Anda bisa melihat donasi, tetapi baru bisa mengklaim setelah admin menyetujui akun.
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.searchRow}>
        <View style={styles.searchFlex}>
          <SearchField
            label="Cari makanan, penyedia, atau alamat"
            value={search}
            onSearch={value => { setSearch(value); setPage(1); }}
            placeholder="Cari makanan, penyedia, alamat..."
          />
        </View>
        <Pressable
          onPress={() => setShowFilters(open => !open)}
          accessibilityRole="button"
          accessibilityLabel={`Filter kategori dan urutan${activeFilterCount ? `, ${activeFilterCount} aktif` : ''}`}
          accessibilityState={{ expanded: showFilters }}
          style={({ pressed }) => [
            styles.filterToggle,
            {
              backgroundColor: showFilters || activeFilterCount > 0 ? theme.secondary : theme.card,
              borderColor: showFilters || activeFilterCount > 0 ? theme.primary : theme.input,
              opacity: pressed ? 0.8 : 1,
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
        </Pressable>
      </View>

      {showFilters ? (
        <View style={[styles.filterPanel, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.filterHeader}>
            <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              KATEGORI MAKANAN
            </Text>
            {activeFilterCount > 0 ? (
              <Pressable onPress={resetFilters} accessibilityRole="button">
                <Text style={[styles.resetText, { color: theme.primary }]}>Reset</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {['Semua', ...DONATION_CATEGORIES].map((item) => (
              <FilterChip
                key={item}
                label={item}
                selected={category === item}
                onPress={() => { setCategory(item); setPage(1); }}
              />
            ))}
          </View>

          <View style={[styles.filterDivider, { backgroundColor: theme.border }]} />

          <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>URUTKAN</Text>
          <View style={[styles.sortSegment, { backgroundColor: theme.muted, borderColor: theme.border }]}>
            {(
              [
                { value: 'urgent', label: 'Paling mendesak', icon: 'flame-outline' },
                { value: 'newest', label: 'Terbaru', icon: 'time-outline' },
              ] as const
            ).map(item => {
              const active = sort === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => { setSort(item.value); setPage(1); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.sortOption, active && { backgroundColor: theme.card }]}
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
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!showFilters && activeFilterCount > 0 ? (
        <View style={styles.activeFiltersBar}>
          {category !== 'Semua' ? (
            <Pressable
              onPress={() => { setCategory('Semua'); setPage(1); }}
              accessibilityRole="button"
              style={[styles.activeTag, { backgroundColor: theme.secondary }]}
            >
              <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
                Kategori: {category}
              </Text>
              <Ionicons name="close" size={14} color={theme.secondaryForeground} />
            </Pressable>
          ) : null}
          {sort !== 'urgent' ? (
            <Pressable
              onPress={() => { setSort('urgent'); setPage(1); }}
              accessibilityRole="button"
              style={[styles.activeTag, { backgroundColor: theme.secondary }]}
            >
              <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
                Urutkan: Terbaru
              </Text>
              <Ionicons name="close" size={14} color={theme.secondaryForeground} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!loading && !loadError && totalCount > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          Menampilkan {visibleDonations.length} dari {totalCount} donasi tersedia
        </Text>
      ) : null}

      {loading && !refreshing ? (
        <ListSkeleton />
      ) : loadError ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Donasi gagal dimuat. Tarik layar untuk mencoba lagi.
          </Text>
        </Card>
      ) : totalCount === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="basket-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {search || category !== 'Semua' ? 'Tidak ada donasi yang cocok' : 'Belum ada donasi tersedia'}
            </Text>
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {search || category !== 'Semua'
                ? 'Coba kata kunci lain atau ubah filter kategori.'
                : 'Tarik ke bawah untuk memuat ulang daftar donasi terbaru.'}
            </Text>
          </View>
        </Card>
      ) : visibleDonations.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Tidak ada donasi yang cocok di halaman ini.
          </Text>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen
      title="Donasi tersedia"
      description="Pilih makanan segar yang bisa Anda jemput sebelum batas konsumsi."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />}
      list={{
        data: visibleDonations,
        renderItem: ({ item: donation }) => {
          const busy = claimingId === donation.id;
          const canAct = !!profile?.is_verified;
          return (
            <Card key={donation.id} style={styles.donationCard}>
              <Pressable
                style={({ pressed }) => [styles.cardTopRow, { opacity: pressed ? 0.78 : 1 }]}
                onPress={() => router.push(`/partner/donation/${donation.id}`)}
                accessibilityRole="button"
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

                  <View style={styles.providerRow}>
                    <Ionicons name="storefront-outline" size={13.5} color={theme.primary} />
                    <Text style={[styles.providerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation.profiles?.organization_name ?? 'Penyedia'}
                    </Text>
                  </View>

                  <View style={styles.cardPillsRow}>
                    <View style={[styles.infoPill, { backgroundColor: theme.secondary }]}>
                      <Text style={[styles.infoPillText, { color: theme.secondaryForeground }]}>
                        {donation.category}
                      </Text>
                    </View>
                    <View style={[styles.infoPill, { backgroundColor: theme.muted }]}>
                      <Text style={[styles.infoPillText, { color: theme.text }]}>
                        {donation.quantity} {donation.unit}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.addressRow}>
                    <Ionicons name="location-outline" size={13.5} color={theme.textSecondary} />
                    <Text style={[styles.addressText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation.pickup_address}
                    </Text>
                  </View>
                </View>
              </Pressable>

              <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
                <Freshness expiry={donation.expiry_time} />
                <View style={styles.actions}>
                  <Pressable
                    onPress={() => openChat(donation.id)}
                    disabled={!canAct || chatId === donation.id}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.chat,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.muted,
                        opacity: !canAct || chatId === donation.id ? 0.5 : pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    {chatId === donation.id ? (
                      <ActivityIndicator color={theme.primary} size="small" />
                    ) : (
                      <>
                        <Ionicons name="chatbubble-ellipses-outline" size={16} color={theme.primary} />
                        <Text style={[styles.actionLabel, { color: theme.primary }]}>Hubungi</Text>
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !canAct || busy }}
                    disabled={!canAct || busy}
                    onPress={() => setClaimTarget(donation)}
                    style={({ pressed }) => [
                      styles.claim,
                      {
                        backgroundColor: !canAct ? theme.muted : theme.primary,
                        opacity: busy ? 0.6 : pressed && canAct ? 0.85 : 1,
                      },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={theme.primaryForeground} size="small" />
                    ) : (
                      <>
                        <Ionicons
                          name="bag-check-outline"
                          size={17}
                          color={!canAct ? theme.textSecondary : theme.primaryForeground}
                        />
                        <Text
                          style={[
                            styles.actionLabel,
                            { color: !canAct ? theme.textSecondary : theme.primaryForeground },
                          ]}
                        >
                          Klaim
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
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
        visible={claimTarget !== null}
        tone="primary"
        icon="bag-check-outline"
        title="Klaim donasi ini?"
        subtitle={
          claimTarget
            ? `${claimTarget.food_name} · ${claimTarget.quantity} ${claimTarget.unit}`
            : undefined
        }
        bullets={
          claimTarget
            ? [
                { icon: 'location-outline', text: `Lokasi jemput: ${claimTarget.pickup_address}` },
                { icon: 'time-outline', text: 'Segera jemput makanan sebelum batas layak konsumsi berakhir.' },
              ]
            : undefined
        }
        confirmLabel="Ya, klaim donasi"
        cancelLabel="Batal"
        loading={claimingId !== null}
        onConfirm={() => {
          if (claimTarget) void claim(claimTarget);
        }}
        onClose={() => setClaimTarget(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  noticeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeCopy: { flex: 1, gap: 2 },
  noticeTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 14.5 },
  notice: { fontFamily, fontSize: 13, lineHeight: 18 },

  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchFlex: { flex: 1 },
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
  filterBadgeText: { fontFamily: jakartaFont('bold'), fontSize: 10.5, lineHeight: 13 },
  filterPanel: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 12 },
  filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterSectionTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 11, letterSpacing: 0.7 },
  resetText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  filterDivider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  sortSegment: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, gap: 4 },
  sortOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  sortOptionText: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  activeFiltersBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  activeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeTagText: { fontFamily: jakartaFont('bold'), fontSize: 12 },
  resultMeta: { fontFamily: jakartaFont('semibold'), fontSize: 12.5, marginBottom: -4 },

  donationCard: { padding: 15, gap: 12 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  cardThumb: { width: 74, height: 74, borderRadius: 16 },
  cardThumbPlaceholder: { width: 74, height: 74, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cardInfo: { flex: 1, gap: 5 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  cardName: { flex: 1, fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.3 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  providerText: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 12.5 },
  cardPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 1 },
  infoPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  infoPillText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressText: { flex: 1, fontFamily, fontSize: 12.5 },
  cardFooter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 10 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  claim: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  actionLabel: { fontFamily: jakartaFont('bold'), fontSize: 14 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});

const PAGE_SIZE = 10;
