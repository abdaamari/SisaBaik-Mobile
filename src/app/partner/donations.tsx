import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BrandMark } from '@/components/brand';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { DonationsMap, distanceKm, formatDistance } from '@/components/donations-map';
import { Chip as FilterChip, SearchField } from '@/components/form';
import { Freshness } from '@/components/freshness';
import { HorizontalScrollRow } from '@/components/horizontal-scroll-bar';
import { Pagination } from '@/components/pagination';
import { Card, Screen } from '@/components/screen';
import { MediaCardSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { useToast } from '@/components/toast';
import { fontFamily, jakartaFont, Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { DONATION_CATEGORIES } from '@/lib/donations';
import { canClaimDonation, searchFilter } from '@/lib/feature-rules';
import { categoryLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { schedulePickupReminder } from '@/lib/pickup-reminders';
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
  latitude: number | null;
  longitude: number | null;
  profiles: { organization_name: string } | null;
};

export default function PartnerDonations() {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const toast = useToast();
  const { profile } = useAuth();

  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimTarget, setClaimTarget] = useState<AvailableDonation | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [sort, setSort] = useState<'urgent' | 'newest'>('urgent');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [page, setPage] = useState(1);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const readCachedLocation = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const last = await Location.getLastKnownPositionAsync({ maxAge: 900_000 });
        if (active && last) {
          setUserLocation({ latitude: last.coords.latitude, longitude: last.coords.longitude });
        }
      } catch {
        // Lokasi bersifat opsional untuk estimasi jarak.
      }
    };
    void readCachedLocation();
    return () => { active = false; };
  }, []);

  const { data, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('donations')
          .select(
            'id, food_name, category, quantity, unit, expiry_time, pickup_address, image_url, latitude, longitude, profiles!donations_provider_id_fkey(organization_name), matching_provider:profiles!donations_provider_id_fkey()',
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
      Alert.alert(
        pick('Donasi belum dapat diklaim', 'Cannot claim donation'),
        pick(
          'Pastikan akun terverifikasi dan donasi belum kedaluwarsa.',
          'Make sure your account is verified and the donation has not expired.'
        )
      );
      return;
    }
    setClaimingId(donation.id);
    try {
      const { data, error } = await supabase.rpc('claim_donation', {
        p_donation_id: donation.id,
      });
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

      setClaimTarget(null);
      toast.show({
        title: pick('Donasi berhasil diklaim', 'Donation claimed'),
        message: reminder.scheduled
          ? pick(
              `Pengingat dipasang ${reminder.leadMinutes} menit sebelum kedaluwarsa.`,
              `Reminder set for ${reminder.leadMinutes} minutes before expiry.`
            )
          : pick(
              'Pantau penjemputannya di menu Pesanan saya.',
              'Track your pickup in My orders.'
            ),
      });
      router.push('/partner/orders');
    } catch (error) {
      Alert.alert(
        pick('Gagal mengklaim', 'Claim failed'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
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
      {profile && !profile.is_verified ? (
        <View style={[styles.noticeBanner, { backgroundColor: theme.soonSoft, borderColor: theme.soon }]}>
          <View style={[styles.noticeIcon, { backgroundColor: theme.card }]}>
            <Ionicons name="shield-half-outline" size={20} color={theme.soonInk} />
          </View>
          <View style={styles.noticeCopy}>
            <Text style={[styles.noticeTitle, { color: theme.soonInk }]}>
              {pick('Akun belum diverifikasi', 'Account not verified')}
            </Text>
            <Text style={[styles.notice, { color: theme.soonInk }]}>
              {pick(
                'Anda bisa melihat donasi, tetapi baru bisa mengklaim setelah admin menyetujui akun.',
                'You can browse donations, but you can only claim once an admin approves your account.'
              )}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.searchRow}>
        <View style={styles.searchFlex}>
          <SearchField
            label={pick('Cari makanan, penyedia, atau alamat', 'Search food, provider, or address')}
            value={search}
            onSearch={value => { setSearch(value); setPage(1); }}
            placeholder={pick('Cari makanan, penyedia, alamat...', 'Search food, provider, address...')}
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

      <HorizontalScrollRow
        style={styles.catBleed}
        contentContainerStyle={styles.catRow}
      >
        {['Semua', ...DONATION_CATEGORIES].map((item) => {
          const selected = category === item;
          return (
            <SpringPressable
              key={item}
              onPress={() => { setCategory(item); setPage(1); }}
              scaleTo={0.93}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.catTab,
                {
                  backgroundColor: selected ? theme.primary : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.catTabLabel,
                  { color: selected ? theme.primaryForeground : theme.text },
                ]}
              >
                {item === 'Semua' ? pick('Semua', 'All') : categoryLabel(item, lang)}
              </Text>
            </SpringPressable>
          );
        })}
      </HorizontalScrollRow>

      {showFilters ? (
        <View style={[styles.filterPanel, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.filterHeader}>
            <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              {pick('KATEGORI MAKANAN', 'FOOD CATEGORY')}
            </Text>
            {activeFilterCount > 0 ? (
              <SpringPressable onPress={resetFilters} scaleTo={0.92} accessibilityRole="button">
                <Text style={[styles.resetText, { color: theme.primary }]}>
                  {pick('Reset', 'Reset')}
                </Text>
              </SpringPressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {['Semua', ...DONATION_CATEGORIES].map((item) => (
              <FilterChip
                key={item}
                label={item === 'Semua' ? pick('Semua', 'All') : categoryLabel(item, lang)}
                selected={category === item}
                onPress={() => { setCategory(item); setPage(1); }}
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
                { value: 'urgent', label: pick('Paling mendesak', 'Most urgent'), icon: 'flame-outline' },
                { value: 'newest', label: pick('Terbaru', 'Newest'), icon: 'time-outline' },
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
                </SpringPressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!showFilters && activeFilterCount > 0 ? (
        <View style={styles.activeFiltersBar}>
          {category !== 'Semua' ? (
            <SpringPressable
              onPress={() => { setCategory('Semua'); setPage(1); }}
              scaleTo={0.92}
              accessibilityRole="button"
              style={[styles.activeTag, { backgroundColor: theme.secondary }]}
            >
              <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
                {pick(
                  `Kategori: ${categoryLabel(category, lang)}`,
                  `Category: ${categoryLabel(category, lang)}`
                )}
              </Text>
              <Ionicons name="close" size={14} color={theme.secondaryForeground} />
            </SpringPressable>
          ) : null}
          {sort !== 'urgent' ? (
            <SpringPressable
              onPress={() => { setSort('urgent'); setPage(1); }}
              scaleTo={0.92}
              accessibilityRole="button"
              style={[styles.activeTag, { backgroundColor: theme.secondary }]}
            >
              <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
                {pick('Urutkan: Terbaru', 'Sort: Newest')}
              </Text>
              <Ionicons name="close" size={14} color={theme.secondaryForeground} />
            </SpringPressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.viewToggleBar, { backgroundColor: theme.muted, borderColor: theme.border }]}>
        {(
          [
            { key: 'list', label: pick('Daftar', 'List'), icon: 'list-outline' },
            { key: 'map', label: pick('Peta terdekat', 'Nearby map'), icon: 'map-outline' },
          ] as const
        ).map((tab) => {
          const active = viewMode === tab.key;
          return (
            <SpringPressable
              key={tab.key}
              onPress={() => setViewMode(tab.key)}
              scaleTo={0.94}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.viewToggleBtn, active && { backgroundColor: theme.card }]}
            >
              <Ionicons name={tab.icon} size={16} color={active ? theme.primary : theme.textSecondary} />
              <Text style={[styles.viewToggleLabel, { color: active ? theme.primary : theme.textSecondary }]}>
                {tab.label}
              </Text>
            </SpringPressable>
          );
        })}
      </View>

      {!loading && !loadError && viewMode === 'map' && visibleDonations.length > 0 ? (
        <DonationsMap
          donations={visibleDonations}
          userLocation={userLocation}
          onSelectDonation={(id) => router.push(`/partner/donation/${id}`)}
        />
      ) : null}

      {loading && !refreshing ? (
        <MediaCardSkeleton isMap={viewMode === 'map'} />
      ) : loadError ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            {pick(
              'Donasi gagal dimuat. Tarik layar untuk mencoba lagi.',
              'Failed to load donations. Pull down to try again.'
            )}
          </Text>
        </Card>
      ) : totalCount === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <BrandMark size={28} color={theme.primary} heartColor={theme.secondary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {search || category !== 'Semua'
                ? pick('Tidak ada donasi yang cocok', 'No matching donations')
                : pick('Belum ada donasi tersedia', 'No donations available yet')}
            </Text>
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {search || category !== 'Semua'
                ? pick(
                    'Coba kata kunci lain atau ubah filter kategori.',
                    'Try another keyword or change the category filter.'
                  )
                : pick(
                    'Tarik ke bawah untuk memuat ulang daftar donasi terbaru.',
                    'Pull down to refresh the latest donations.'
                  )}
            </Text>
          </View>
        </Card>
      ) : visibleDonations.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            {pick(
              'Tidak ada donasi yang cocok di halaman ini.',
              'No matching donations on this page.'
            )}
          </Text>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen
      title={pick('Donasi tersedia', 'Available donations')}
      description={pick(
        'Pilih makanan segar yang bisa Anda jemput sebelum batas konsumsi.',
        'Pick fresh surplus food you can collect before its best-before time.'
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />}
      list={
        viewMode === 'map'
          ? undefined
          : {
        data: visibleDonations,
        renderItem: ({ item: donation }) => {
          const busy = claimingId === donation.id;
          const canAct = !!profile?.is_verified;
          const distLabel =
            userLocation && donation.latitude !== null && donation.longitude !== null
              ? formatDistance(
                  distanceKm(userLocation, {
                    latitude: donation.latitude,
                    longitude: donation.longitude,
                  })
                )
              : null;
          return (
            <Card key={donation.id} style={styles.donationCard}>
              <SpringPressable
                scaleTo={0.985}
                haptic
                onPress={() => router.push(`/partner/donation/${donation.id}`)}
              >
                <View style={styles.mediaWrap}>
                  {donation.image_url ? (
                    <Image
                      source={donation.image_url}
                      cachePolicy="memory-disk"
                      contentFit="cover"
                      style={styles.mediaPhoto}
                    />
                  ) : (
                    <View style={[styles.mediaPlaceholder, { backgroundColor: theme.secondary }]}>
                      <Ionicons name="restaurant-outline" size={34} color={theme.primary} />
                    </View>
                  )}

                  <View style={[styles.floatingCatPill, { backgroundColor: theme.card }]}>
                    <Text style={[styles.floatingCatText, { color: theme.text }]}>
                      {categoryLabel(donation.category, lang)}
                    </Text>
                  </View>

                  {distLabel ? (
                    <View style={[styles.floatingDistPill, { backgroundColor: theme.freshSoft }]}>
                      <Ionicons name="navigate" size={11} color={theme.freshInk} />
                      <Text style={[styles.distPillText, { color: theme.freshInk }]}>
                        {distLabel}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.floatingQtyPill}>
                    <Ionicons name="cube-outline" size={12} color="#FFFFFF" />
                    <Text style={styles.floatingQtyText}>
                      {donation.quantity.toLocaleString(locale)} {unitLabel(donation.unit, lang)}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>
                      {donation.food_name}
                    </Text>
                    <Ionicons name="chevron-forward" size={17} color={theme.textSecondary} />
                  </View>

                  <View style={styles.providerRow}>
                    <Ionicons name="storefront-outline" size={13} color={theme.primary} />
                    <Text style={[styles.providerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {donation.profiles?.organization_name ?? pick('Penyedia', 'Provider')} · {donation.pickup_address}
                    </Text>
                  </View>
                </View>
              </SpringPressable>

              <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
                <Freshness expiry={donation.expiry_time} />
                <View style={styles.actions}>
                  <SpringPressable
                    onPress={() => openChat(donation.id)}
                    disabled={!canAct || chatId === donation.id}
                    accessibilityRole="button"
                    style={[
                      styles.chat,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.muted,
                        opacity: !canAct || chatId === donation.id ? 0.5 : 1,
                      },
                    ]}
                  >
                    {chatId === donation.id ? (
                      <ActivityIndicator color={theme.primary} size="small" />
                    ) : (
                      <>
                        <Ionicons name="chatbubble-ellipses-outline" size={16} color={theme.primary} />
                        <Text style={[styles.actionLabel, { color: theme.primary }]}>
                          {pick('Hubungi', 'Contact')}
                        </Text>
                      </>
                    )}
                  </SpringPressable>

                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !canAct || busy }}
                    disabled={!canAct || busy}
                    scaleTo={0.96}
                    haptic="impact"
                    onPress={() => setClaimTarget(donation)}
                    style={[
                      styles.claim,
                      {
                        backgroundColor: !canAct ? theme.muted : theme.primary,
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
                          size={17}
                          color={!canAct ? theme.textSecondary : theme.primaryForeground}
                        />
                        <Text
                          style={[
                            styles.actionLabel,
                            { color: !canAct ? theme.textSecondary : theme.primaryForeground },
                          ]}
                        >
                          {pick('Klaim', 'Claim')}
                        </Text>
                      </>
                    )}
                  </SpringPressable>
                </View>
              </View>
            </Card>
          );
        },
        ListFooterComponent: (!loading || refreshing) && !loadError
          ? <Pagination page={page} size={PAGE_SIZE} total={totalCount} onChange={setPage} />
          : undefined,
      }
      }
    >
      {filters}

      <ConfirmSheet
        visible={claimTarget !== null}
        tone="primary"
        icon="bag-check-outline"
        title={pick('Klaim donasi ini?', 'Claim this donation?')}
        subtitle={
          claimTarget
            ? `${claimTarget.food_name} · ${claimTarget.quantity.toLocaleString(locale)} ${unitLabel(claimTarget.unit, lang)}`
            : undefined
        }
        bullets={
          claimTarget
            ? [
                {
                  icon: 'location-outline',
                  text: pick(
                    `Lokasi jemput: ${claimTarget.pickup_address}`,
                    `Pickup location: ${claimTarget.pickup_address}`
                  ),
                },
                {
                  icon: 'time-outline',
                  text: pick(
                    'Segera jemput makanan sebelum batas layak konsumsi berakhir.',
                    'Pick up the food promptly before the best-before time expires.'
                  ),
                },
              ]
            : undefined
        }
        confirmLabel={pick('Geser untuk klaim donasi', 'Slide to claim donation')}
        confirmMode="slide"
        cancelLabel={pick('Batal', 'Cancel')}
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
  catBleed: { marginHorizontal: -20 },
  catRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  catTab: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  catTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  viewToggleBar: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, gap: 4 },
  viewToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  viewToggleLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  distPillText: { fontFamily: jakartaFont('bold'), fontSize: 11 },

  donationCard: { padding: 0, overflow: 'hidden' },
  mediaWrap: { width: '100%', height: 152, position: 'relative' },
  mediaPhoto: { width: '100%', height: '100%' },
  mediaPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  floatingCatPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  floatingCatText: { fontFamily: jakartaFont('bold'), fontSize: 11 },
  floatingDistPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8.5,
    paddingVertical: 4,
    borderRadius: 999,
  },
  floatingQtyPill: {
    position: 'absolute',
    bottom: 9,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 22, 46, 0.74)',
  },
  floatingQtyText: { color: '#FFFFFF', fontFamily: jakartaFont('bold'), fontSize: 11.5 },

  cardBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, gap: 4 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  cardName: { flex: 1, fontFamily: jakartaFont('extrabold'), fontSize: 16, letterSpacing: -0.3 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  providerText: { flex: 1, fontFamily, fontSize: 12.5 },
  cardFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  chat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  claim: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  actionLabel: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});

const PAGE_SIZE = 10;
