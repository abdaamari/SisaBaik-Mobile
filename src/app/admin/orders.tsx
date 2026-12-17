import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SearchField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { searchFilter } from '@/lib/feature-rules';
import { orderStatusLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  status: 'pending' | 'in_transit' | 'completed' | 'cancelled';
  claimed_at: string;
  donations: { food_name: string; profiles: { organization_name: string } | null } | null;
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

const STATUS: Record<Row['status'], { bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  pending: { bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  in_transit: { bg: 'secondary', ink: 'secondaryForeground', dot: 'primary' },
  completed: { bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  cancelled: { bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function AdminOrders() {
  const params = useLocalSearchParams<{ status?: string }>();
  return <OrdersList key={params.status ?? 'all'} status={params.status} />;
}

function OrdersList({ status }: { status?: string }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<Row['status'] | 'all'>(
    ['pending', 'in_transit', 'completed', 'cancelled'].includes(status ?? '') ? (status as Row['status']) : 'all'
  );
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error: loadError, refresh: handleRefresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('orders')
          .select(
            'id, status, claimed_at, donations!inner(food_name, profiles!donations_provider_id_fkey(organization_name)), profiles!orders_partner_id_fkey(organization_name), matching_donation:donations(matching_provider:profiles!donations_provider_id_fkey()), matching_partner:profiles!orders_partner_id_fkey()',
            { count: 'exact' }
          )
          .order('claimed_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1);
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
        if (search.trim()) {
          query = query
            .or(searchFilter(['organization_name'], search), { referencedTable: 'matching_partner' })
            .or(searchFilter(['organization_name'], search), { referencedTable: 'matching_donation.matching_provider' })
            .or(`${searchFilter(['food_name'], search)},matching_provider.not.is.null`, { referencedTable: 'matching_donation' })
            .or('matching_donation.not.is.null,matching_partner.not.is.null');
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
  const getStatusLabel = (value: Row['status']) =>
    value === 'pending' ? pick('Menunggu', 'Pending') : orderStatusLabel(value, lang);

  const header = (
    <>
      <SearchField
        label={pick('Cari pesanan', 'Search orders')}
        value={search}
        onSearch={value => { setSearch(value); setPage(1); }}
        placeholder={pick('Cari makanan, penyedia, atau mitra...', 'Search food, provider, or partner...')}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
        {(['all', 'pending', 'in_transit', 'completed', 'cancelled'] as const).map((item) => {
          const selected = statusFilter === item;
          const dotColor = item === 'all' ? undefined : theme[STATUS[item].dot];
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
                {item === 'all' ? pick('Semua', 'All') : getStatusLabel(item)}
              </Text>
            </SpringPressable>
          );
        })}
      </ScrollView>

      {!pending && !loadError && data.total > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          {pick(
            `Menampilkan ${data.rows.length.toLocaleString(locale)} dari ${data.total.toLocaleString(locale)} pesanan`,
            `Showing ${data.rows.length.toLocaleString(locale)} of ${data.total.toLocaleString(locale)} orders`
          )}
        </Text>
      ) : null}

      {pending ? (
        <ListSkeleton />
      ) : loadError ? (
        <Card>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>
            {pick(
              'Pesanan gagal dimuat. Tarik layar untuk mencoba lagi.',
              'Failed to load orders. Pull down to try again.'
            )}
          </Text>
        </Card>
      ) : data.total === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="bag-handle-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {pick('Belum ada pesanan', 'No orders yet')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {pick(
                'Tidak ada pesanan yang cocok dengan filter atau pencarian saat ini.',
                'No orders match your current filter or search.'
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
      title={pick('Pesanan', 'Orders')}
      description={pick(
        'Pantau seluruh pesanan penjemputan dan penyaluran.',
        'Monitor all pickup and distribution orders.'
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}
      list={{
        data: pending || loadError ? [] : data.rows,
        ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
        renderItem: ({ item: row }) => {
          const status = STATUS[row.status];
          return (
            <Card key={row.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { backgroundColor: theme[status.bg] }]}>
                  <Ionicons name="bag-handle-outline" size={21} color={theme[status.ink]} />
                </View>
                <View style={styles.titleCopy}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                    {row.donations?.food_name ?? pick('Donasi', 'Donation')}
                  </Text>
                  <View style={[styles.statusPill, { backgroundColor: theme[status.bg] }]}>
                    <View style={[styles.statusDot, { backgroundColor: theme[status.dot] }]} />
                    <Text style={[styles.statusText, { color: theme[status.ink] }]}>
                      {getStatusLabel(row.status)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={[styles.metaBox, { borderTopColor: theme.border }]}>
                <View style={styles.metaRow}>
                  <Ionicons name="storefront-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {pick('Penyedia', 'Provider')}: {row.donations?.profiles?.organization_name ?? '-'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="people-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {pick('Mitra', 'Partner')}: {row.profiles?.organization_name ?? '-'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="time-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {pick(
                      `Diklaim ${formatDateTime(row.claimed_at, locale)}`,
                      `Claimed ${formatDateTime(row.claimed_at, locale)}`
                    )}
                  </Text>
                </View>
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
  statusRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusTabDot: { width: 7, height: 7, borderRadius: 4 },
  statusTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  resultMeta: { fontFamily: jakartaFont('semibold'), fontSize: 12.5, marginBottom: -4 },

  card: { padding: 15, gap: 11 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  titleCopy: { flex: 1, gap: 5 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.3 },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8.5,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  metaBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { flex: 1, fontFamily, fontSize: 13, lineHeight: 18 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
