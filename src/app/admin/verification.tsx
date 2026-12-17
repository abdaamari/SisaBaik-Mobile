import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PrimaryButton, SearchField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { searchFilter } from '@/lib/feature-rules';
import { orgTypeLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type PendingPartner = {
  id: string;
  organization_name: string;
  organization_type: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
};

function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export default function AdminVerification() {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error: loadError, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('profiles')
          .select('id, organization_name, organization_type, phone, address, created_at', { count: 'exact' })
          .eq('role', 'partner')
          .eq('is_verified', false)
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1);
        if (search.trim()) {
          query = query.or(searchFilter(['organization_name', 'organization_type', 'address', 'phone'], search));
        }
        const { data, error, count } = await query.abortSignal(signal);
        if (error) throw new Error(error.message);
        return { rows: (data ?? []) as PendingPartner[], total: count ?? 0 };
      },
      [page, search]
    ),
    { rows: [] as PendingPartner[], total: 0 }
  );

  const pending = loading && !refreshing;

  const verify = (partner: PendingPartner) => {
    Alert.alert(
      pick('Verifikasi mitra ini?', 'Verify this partner?'),
      pick(
        `${partner.organization_name} akan dapat mengklaim donasi setelah diverifikasi.`,
        `${partner.organization_name} will be able to claim donations once verified.`
      ),
      [
        { text: pick('Batal', 'Cancel'), style: 'cancel' },
        {
          text: pick('Verifikasi', 'Verify'),
          onPress: async () => {
            setBusyId(partner.id);
            try {
              const { data, error } = await supabase.rpc('verify_profile', {
                p_profile_id: partner.id,
                p_verified: true,
              } as never);
              if (error) throw error;
              const result = data as { success?: boolean; error?: string } | null;
              if (result?.success === false) {
                throw new Error(result.error ?? pick('Verifikasi gagal.', 'Verification failed.'));
              }
              await refresh();
            } catch (error) {
              Alert.alert(
                pick('Gagal memverifikasi mitra', 'Failed to verify partner'),
                error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
              );
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const header = (
    <>
      <SearchField
        label={pick('Cari mitra', 'Search partners')}
        value={search}
        onSearch={value => { setSearch(value); setPage(1); }}
        placeholder={pick('Cari nama organisasi, jenis, alamat...', 'Search organization, type, address...')}
      />

      {!pending && !loadError && data.total > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          {pick(
            `${data.total.toLocaleString(locale)} mitra menunggu verifikasi`,
            `${data.total.toLocaleString(locale)} ${data.total === 1 ? 'partner' : 'partners'} awaiting verification`
          )}
        </Text>
      ) : null}

      {pending ? (
        <ListSkeleton />
      ) : loadError ? (
        <Card>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            {pick('Daftar mitra gagal dimuat', 'Failed to load partners')}
          </Text>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>{loadError}</Text>
          <PrimaryButton label={pick('Muat ulang', 'Reload')} variant="outline" onPress={refresh} loading={loading} />
        </Card>
      ) : data.total === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View
              style={[
                styles.emptyIconWrap,
                { backgroundColor: search ? theme.secondary : theme.freshSoft },
              ]}
            >
              <Ionicons
                name={search ? 'search-outline' : 'checkmark-done-circle-outline'}
                size={28}
                color={search ? theme.primary : theme.freshInk}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {search
                ? pick('Mitra tidak ditemukan', 'No partners found')
                : pick('Semua mitra sudah terverifikasi', 'All partners are verified')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {search
                ? pick(
                    'Coba kata kunci lain untuk mencari pendaftaran mitra.',
                    'Try another keyword to search partner registrations.'
                  )
                : pick(
                    'Tidak ada pendaftaran mitra baru yang menunggu persetujuan saat ini.',
                    'No new partner registrations are awaiting approval right now.'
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
      title={pick('Verifikasi mitra', 'Partner verification')}
      description={pick(
        'Periksa pendaftaran mitra sebelum mereka dapat mengklaim donasi.',
        'Review partner registrations before they can claim donations.'
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}
      list={{
        data: pending || loadError ? [] : data.rows,
        ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
        renderItem: ({ item: partner }) => {
          const busy = busyId === partner.id;
          return (
            <Card key={partner.id} style={styles.partnerCard}>
              <View style={styles.cardTop}>
                <View style={[styles.avatarBox, { backgroundColor: theme.soonSoft }]}>
                  <Ionicons name="shield-half-outline" size={22} color={theme.soonInk} />
                </View>
                <View style={styles.titleCopy}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                    {partner.organization_name}
                  </Text>
                  <View style={styles.pillsRow}>
                    <View style={[styles.statusPill, { backgroundColor: theme.soonSoft }]}>
                      <View style={[styles.statusDot, { backgroundColor: theme.soon }]} />
                      <Text style={[styles.statusText, { color: theme.soonInk }]}>
                        {pick('Menunggu', 'Pending')}
                      </Text>
                    </View>
                    {partner.organization_type ? (
                      <View style={[styles.typePill, { backgroundColor: theme.muted }]}>
                        <Text style={[styles.typePillText, { color: theme.textSecondary }]}>
                          {orgTypeLabel(partner.organization_type, lang)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              <View style={[styles.detailsBox, { borderTopColor: theme.border }]}>
                <View style={styles.detailRow}>
                  <Ionicons name="location-outline" size={15} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {partner.address || pick('Alamat belum diisi', 'Address not provided')}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="call-outline" size={15} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {partner.phone || pick('Telepon belum diisi', 'Phone not provided')}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="calendar-outline" size={15} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {pick(
                      `Mendaftar ${formatDate(partner.created_at, locale)}`,
                      `Registered ${formatDate(partner.created_at, locale)}`
                    )}
                  </Text>
                </View>
              </View>

              <SpringPressable
                onPress={() => verify(partner)}
                disabled={busyId !== null}
                scaleTo={0.96}
                haptic="impact"
                accessibilityRole="button"
                style={[
                  styles.verifyBtn,
                  {
                    backgroundColor: theme.primary,
                    opacity: busyId !== null ? 0.55 : 1,
                  },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={theme.primaryForeground} size="small" />
                ) : (
                  <>
                    <Ionicons name="shield-checkmark-outline" size={18} color={theme.primaryForeground} />
                    <Text style={[styles.verifyBtnText, { color: theme.primaryForeground }]}>
                      {pick('Verifikasi mitra', 'Verify partner')}
                    </Text>
                  </>
                )}
              </SpringPressable>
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
  resultMeta: { fontFamily: jakartaFont('semibold'), fontSize: 12.5, marginBottom: -4 },
  partnerCard: { padding: 15, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBox: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  titleCopy: { flex: 1, gap: 5 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16.5, letterSpacing: -0.3 },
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
  typePill: { paddingHorizontal: 8.5, paddingVertical: 3.5, borderRadius: 999 },
  typePillText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  detailsBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  meta: { flex: 1, fontFamily, fontSize: 13.5, lineHeight: 19 },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    borderRadius: 14,
    paddingVertical: 11,
  },
  verifyBtnText: { fontFamily: jakartaFont('bold'), fontSize: 14.5 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16, textAlign: 'center' },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
