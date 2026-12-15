import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SearchField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { fontFamily, jakartaFont, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { searchFilter } from '@/lib/feature-rules';
import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  points_spent: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  created_at: string;
  rewards: { name: string } | null;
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

const STATUS: Record<Row['status'], { label: string; bg: ThemeColor; ink: ThemeColor; dot: ThemeColor }> = {
  pending: { label: 'Menunggu', bg: 'soonSoft', ink: 'soonInk', dot: 'soon' },
  fulfilled: { label: 'Selesai', bg: 'freshSoft', ink: 'freshInk', dot: 'fresh' },
  cancelled: { label: 'Dibatalkan', bg: 'urgentSoft', ink: 'urgentInk', dot: 'urgent' },
};

export default function AdminRedemptions() {
  const theme = useTheme();
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Row['status']>('pending');
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('reward_redemptions')
          .select(
            'id, points_spent, status, created_at, rewards(name), profiles!reward_redemptions_user_id_fkey(organization_name), matching_reward:rewards(), matching_provider:profiles!reward_redemptions_user_id_fkey()',
            { count: 'exact' }
          )
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1);
        if (filter !== 'all') query = query.eq('status', filter);
        if (search.trim()) {
          query = query
            .or(searchFilter(['name'], search), { referencedTable: 'matching_reward' })
            .or(searchFilter(['organization_name'], search), { referencedTable: 'matching_provider' })
            .or('matching_reward.not.is.null,matching_provider.not.is.null');
        }
        const result = await query.abortSignal(signal);
        if (result.error) throw new Error(result.error.message);
        return { rows: result.data as unknown as Row[], total: result.count ?? 0 };
      },
      [filter, page, search]
    ),
    { rows: [] as Row[], total: 0 }
  );

  const pending = loading && !refreshing;

  const updateStatus = async (row: Row, status: 'fulfilled' | 'cancelled') => {
    if (busyId) return;
    setBusyId(row.id);
    try {
      const { error } = await supabase
        .from('reward_redemptions')
        .update({ status })
        .eq('id', row.id)
        .eq('status', 'pending')
        .select('id')
        .single();
      if (error) throw error;
      await load();
    } catch (error) {
      Alert.alert('Gagal memperbarui penukaran', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  const confirm = (row: Row, status: 'fulfilled' | 'cancelled') => {
    const label = status === 'fulfilled' ? 'Selesaikan' : 'Batalkan';
    Alert.alert(
      `${label} penukaran?`,
      status === 'cancelled'
        ? 'Poin akan dikembalikan ke penyedia.'
        : 'Pastikan hadiah sudah diserahkan. Stok akan dikurangi.',
      [
        { text: 'Kembali', style: 'cancel' },
        {
          text: label,
          style: status === 'cancelled' ? 'destructive' : 'default',
          onPress: () => updateStatus(row, status),
        },
      ]
    );
  };

  const filters: { value: 'all' | Row['status']; label: string }[] = [
    { value: 'pending', label: 'Menunggu' },
    { value: 'fulfilled', label: 'Selesai' },
    { value: 'cancelled', label: 'Dibatalkan' },
    { value: 'all', label: 'Semua' },
  ];

  const header = (
    <>
      <SearchField
        label="Cari nama hadiah atau organisasi penyedia"
        placeholder="Cari hadiah atau organisasi..."
        value={search}
        onSearch={value => { setSearch(value); setPage(1); }}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
        {filters.map(item => {
          const selected = filter === item.value;
          const dotColor = item.value === 'all' ? undefined : theme[STATUS[item.value].dot];
          return (
            <Pressable
              key={item.value}
              onPress={() => { setFilter(item.value); setPage(1); }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.statusTab,
                {
                  backgroundColor: selected ? theme.primary : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                  opacity: pressed ? 0.82 : 1,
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
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!pending && !error && data.total > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          Menampilkan {data.rows.length} dari {data.total} permintaan
        </Text>
      ) : null}

      {pending ? (
        <ListSkeleton />
      ) : error ? (
        <Text accessibilityRole="alert" style={{ color: theme.urgentInk }}>{error}</Text>
      ) : data.total === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="ticket-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Tidak ada penukaran</Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              Tidak ada permintaan penukaran hadiah untuk filter ini.
            </Text>
          </View>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen
      back
      title="Penukaran hadiah"
      description="Setujui atau batalkan permintaan penukaran poin penyedia."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />}
      list={{
        data: pending || error ? [] : data.rows,
        ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
        renderItem: ({ item: row }) => {
          const status = STATUS[row.status];
          const busy = busyId === row.id;
          return (
            <Card key={row.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { backgroundColor: theme[status.bg] }]}>
                  <Ionicons name="gift-outline" size={21} color={theme[status.ink]} />
                </View>
                <View style={styles.titleCopy}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                    {row.rewards?.name ?? 'Hadiah'}
                  </Text>
                  <View style={styles.pillsRow}>
                    <View style={[styles.statusPill, { backgroundColor: theme[status.bg] }]}>
                      <View style={[styles.statusDot, { backgroundColor: theme[status.dot] }]} />
                      <Text style={[styles.statusText, { color: theme[status.ink] }]}>
                        {status.label}
                      </Text>
                    </View>
                    <View style={[styles.pointsPill, { backgroundColor: theme.secondary }]}>
                      <Ionicons name="sparkles" size={12} color={theme.primary} />
                      <Text style={[styles.pointsText, { color: theme.secondaryForeground }]}>
                        {row.points_spent} poin
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={[styles.metaBox, { borderTopColor: theme.border }]}>
                <View style={styles.metaRow}>
                  <Ionicons name="storefront-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {row.profiles?.organization_name ?? 'Penyedia'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="time-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {formatDateTime(row.created_at)}
                  </Text>
                </View>
              </View>

              {row.status === 'pending' ? (
                <View style={styles.actions}>
                  <Pressable
                    onPress={() => confirm(row, 'fulfilled')}
                    disabled={busy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.approveBtn,
                      { backgroundColor: theme.primary, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={theme.primaryForeground} size="small" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={17} color={theme.primaryForeground} />
                        <Text style={[styles.buttonLabel, { color: theme.primaryForeground }]}>Selesaikan</Text>
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={() => confirm(row, 'cancelled')}
                    disabled={busy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.cancelBtn,
                      { backgroundColor: theme.destructiveSoft, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Ionicons name="close-circle-outline" size={17} color={theme.destructiveInk} />
                    <Text style={[styles.buttonLabel, { color: theme.destructiveInk }]}>Batalkan</Text>
                  </Pressable>
                </View>
              ) : null}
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

  card: { padding: 15, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  titleCopy: { flex: 1, gap: 5 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.3 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8.5,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8.5,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  pointsText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  metaBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { flex: 1, fontFamily, fontSize: 13, lineHeight: 18 },

  actions: { flexDirection: 'row', gap: 8 },
  approveBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  cancelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 10,
  },
  buttonLabel: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
