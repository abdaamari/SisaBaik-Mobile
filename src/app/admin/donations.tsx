import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand';
import { SearchField } from '@/components/form';
import { HorizontalScrollRow } from '@/components/horizontal-scroll-bar';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import type { DonationStatus } from '@/lib/donations';
import { searchFilter } from '@/lib/feature-rules';
import { categoryLabel, statusLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  status: DonationStatus;
  created_at: string;
  image_url: string | null;
  profiles: { organization_name: string } | null;
};

function formatDateTime(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

const STATUS_TONE: Record<DonationStatus, { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  available: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  claimed: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  delivered: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function AdminDonations() {
  const params = useLocalSearchParams<{ status?: string }>();
  return <DonationsList key={params.status ?? 'all'} status={params.status} />;
}

function DonationsList({ status }: { status?: string }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<DonationStatus | 'all'>(
    ['available', 'claimed', 'delivered', 'cancelled'].includes(status ?? '') ? (status as DonationStatus) : 'all'
  );
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error: loadError, refresh: handleRefresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('donations')
          .select(
            'id, food_name, category, quantity, unit, status, created_at, image_url, profiles!donations_provider_id_fkey(organization_name), matching_provider:profiles!donations_provider_id_fkey()',
            { count: 'exact' }
          )
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1);
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
        if (search.trim()) {
          query = query
            .or(searchFilter(['organization_name'], search), { referencedTable: 'matching_provider' })
            .or(`${searchFilter(['food_name'], search)},matching_provider.not.is.null`);
        }
        const result = await query.abortSignal(signal);
        if (result.error) throw new Error(result.error.message);
        return { rows: result.data as unknown as Row[], total: result.count ?? 0 };
      },
      [statusFilter, search, page]
    ),
    { rows: [] as Row[], total: 0 }
  );

  const pending = loading && !refreshing;

  const header = (
    <>
      <SearchField
        label={pick('Cari donasi', 'Search donations')}
        value={search}
        onSearch={value => { setSearch(value); setPage(1); }}
        placeholder={pick('Cari makanan atau penyedia...', 'Search food or provider...')}
      />

      <HorizontalScrollRow style={styles.statusBleed} contentContainerStyle={styles.statusRow}>
        {(['all', 'available', 'claimed', 'delivered', 'cancelled'] as const).map((item) => {
          const selected = statusFilter === item;
          const dotColor = item === 'all' ? undefined : theme[STATUS_TONE[item].dot];
          return (
            <SpringPressable
              key={item}
              onPress={() => { setStatusFilter(item); setPage(1); }}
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
                {item === 'all' ? pick('Semua', 'All') : statusLabel(item, lang)}
              </Text>
            </SpringPressable>
          );
        })}
      </HorizontalScrollRow>

      {pending ? (
        <ListSkeleton />
      ) : loadError ? (
        <Card>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>
            {pick(
              'Donasi gagal dimuat. Tarik layar untuk mencoba lagi.',
              'Failed to load donations. Pull down to try again.'
            )}
          </Text>
        </Card>
      ) : data.total === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <BrandMark size={28} color={theme.primary} heartColor={theme.secondary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {pick('Belum ada donasi', 'No donations yet')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {pick(
                'Tidak ada donasi yang cocok dengan filter atau pencarian saat ini.',
                'No donations match your current filter or search.'
              )}
            </Text>
          </View>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen
      back
      title={pick('Donasi', 'Donations')}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />}
      list={{
        data: pending || loadError ? [] : data.rows,
        ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
        renderItem: ({ item: row }) => {
          const tone = STATUS_TONE[row.status];
          return (
            <Card key={row.id} style={styles.card}>
              <View style={styles.cardTop}>
                {row.image_url ? (
                  <SpringPressable
                    scaleTo={0.985}
                    accessibilityRole="link"
                    accessibilityLabel={pick(`Buka foto ${row.food_name}`, `Open photo of ${row.food_name}`)}
                    onPress={() => {
                      if (row.image_url && /^https:\/\//i.test(row.image_url)) {
                        void Linking.openURL(row.image_url);
                      }
                    }}
                  >
                    <Image source={row.image_url} cachePolicy="memory-disk" contentFit="cover" style={styles.thumb} />
                  </SpringPressable>
                ) : (
                  <View style={[styles.thumbPlaceholder, { backgroundColor: theme.secondary }]}>
                    <Ionicons name="restaurant-outline" size={24} color={theme.primary} />
                  </View>
                )}

                <View style={styles.copy}>
                  <View style={styles.titleLine}>
                    <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                      {row.food_name}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: theme[tone.bg] }]}>
                      <View style={[styles.statusDot, { backgroundColor: theme[tone.dot] }]} />
                      <Text style={[styles.statusText, { color: theme[tone.ink] }]}>
                        {statusLabel(row.status, lang)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.providerRow}>
                    <Ionicons name="storefront-outline" size={13} color={theme.primary} />
                    <Text style={[styles.providerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {row.profiles?.organization_name ?? pick('Penyedia', 'Provider')}
                    </Text>
                  </View>
                  <Text style={[styles.metaCompact, { color: theme.textSecondary }]} numberOfLines={1}>
                    {row.quantity.toLocaleString(locale)} {unitLabel(row.unit, lang)} · {categoryLabel(row.category, lang)}
                  </Text>
                </View>
              </View>

              <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
                <View style={styles.timeRow}>
                  <Ionicons name="time-outline" size={13.5} color={theme.textSecondary} />
                  <Text style={[styles.timeText, { color: theme.textSecondary }]}>
                    {formatDateTime(row.created_at, locale)}
                  </Text>
                </View>
                {row.image_url ? (
                  <SpringPressable
                    scaleTo={0.94}
                    accessibilityRole="link"
                    onPress={() => {
                      if (row.image_url && /^https:\/\//i.test(row.image_url)) {
                        void Linking.openURL(row.image_url);
                      }
                    }}
                  >
                    <Text style={[styles.photoLink, { color: theme.primary }]}>
                      {pick('Lihat foto', 'View photo')}
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>
            </Card>
          );
        },
      }}
    >
      {header}
    </Screen>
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

  card: { padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: 15 },
  thumbPlaceholder: { width: 64, height: 64, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3.5 },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontFamily: jakartaFont('extrabold'), fontSize: 15.5, letterSpacing: -0.3 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  providerText: { flex: 1, fontFamily: jakartaFont('semibold'), fontSize: 12.5 },
  meta: { flex: 1, fontFamily, fontSize: 13 },
  metaCompact: { fontFamily, fontSize: 12 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusDot: { width: 5.5, height: 5.5, borderRadius: 3 },
  statusText: { fontFamily: jakartaFont('bold'), fontSize: 11 },
  cardFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  timeText: { fontFamily, fontSize: 12 },
  photoLink: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
