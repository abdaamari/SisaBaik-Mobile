import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Chip, SearchField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Spacing, type ThemeColor } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { searchFilter } from '@/lib/feature-rules';
import { orgTypeLabel, roleLabel, useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type UserRow = {
  id: string;
  role: 'provider' | 'partner' | 'admin';
  organization_name: string;
  organization_type: string | null;
  phone: string | null;
  address: string | null;
  is_verified: boolean;
  created_at: string;
};

function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

const ROLE: Record<
  UserRow['role'],
  { bg: ThemeColor; ink: ThemeColor; icon: keyof typeof Ionicons.glyphMap }
> = {
  provider: { bg: 'secondary', ink: 'secondaryForeground', icon: 'storefront-outline' },
  partner: { bg: 'soonSoft', ink: 'soonInk', icon: 'people-outline' },
  admin: { bg: 'muted', ink: 'textSecondary', icon: 'shield-checkmark-outline' },
};

type RoleFilter = UserRow['role'] | 'all';
type VerificationFilter = 'all' | 'verified' | 'unverified';

export default function AdminUsers() {
  const params = useLocalSearchParams<{ role?: string; verified?: string }>();
  return <UsersList key={`${params.role ?? ''}:${params.verified ?? ''}`} params={params} />;
}

function UsersList({ params }: { params: { role?: string; verified?: string } }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>(
    params.role === 'provider' || params.role === 'partner' || params.role === 'admin' ? params.role : 'all'
  );
  const [verificationFilter, setVerificationFilter] = useState<VerificationFilter>(
    params.verified === 'true' ? 'verified' : params.verified === 'false' ? 'unverified' : 'all'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { data, loading, refreshing, error: loadError, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const from = (page - 1) * PAGE_SIZE;
        let query = supabase
          .from('profiles')
          .select('id, role, organization_name, organization_type, phone, address, is_verified, created_at', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, from + PAGE_SIZE - 1);
        if (roleFilter !== 'all') query = query.eq('role', roleFilter);
        if (verificationFilter !== 'all') query = query.eq('is_verified', verificationFilter === 'verified');
        if (search) query = query.or(searchFilter(['organization_name', 'organization_type', 'address', 'phone'], search));
        const { data, error, count } = await query.abortSignal(signal);
        if (error) throw new Error(error.message);
        return { rows: (data ?? []) as UserRow[], total: count ?? 0 };
      },
      [page, roleFilter, search, verificationFilter]
    ),
    { rows: [] as UserRow[], total: 0 }
  );

  const visible = (loading && !refreshing) || loadError ? [] : data.rows;
  const totalCount = data.total;
  const extraFilterCount = verificationFilter !== 'all' ? 1 : 0;

  const changeFilter = <T extends string>(setter: (value: T) => void, value: T) => {
    setPage(1);
    setter(value);
  };

  const verify = async (user: UserRow, verified: boolean) => {
    setBusyId(user.id);
    try {
      const { data, error } = await supabase.rpc('verify_profile', {
        p_profile_id: user.id,
        p_verified: verified,
      } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result && result.success === false) {
        throw new Error(result.error || pick('Gagal memverifikasi', 'Verification failed'));
      }
      await load();
    } catch (error) {
      Alert.alert(
        pick('Gagal memperbarui mitra', 'Failed to update partner'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = async (user: UserRow, role: UserRow['role']) => {
    setBusyId(user.id);
    try {
      const { data, error } = await supabase.rpc('admin_change_profile_role', {
        p_profile_id: user.id,
        p_role: role,
      } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (!result?.success) {
        throw new Error(result?.error ?? pick('Gagal mengubah peran', 'Failed to change role'));
      }
      await load();
      Alert.alert(
        pick('Peran diperbarui', 'Role updated'),
        pick(
          `${user.organization_name} sekarang berperan sebagai ${roleLabel(role, lang)}.`,
          `${user.organization_name} now has the ${roleLabel(role, lang)} role.`
        )
      );
    } catch (error) {
      Alert.alert(
        pick('Gagal mengubah peran', 'Failed to change role'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const filters = (
    <>
      <View style={styles.searchRow}>
        <View style={styles.searchFlex}>
          <SearchField
            label={pick('Cari pengguna', 'Search users')}
            value={search}
            onSearch={(value) => changeFilter(setSearch, value)}
            placeholder={pick('Cari organisasi, alamat, telepon...', 'Search organization, address, phone...')}
          />
        </View>
        <SpringPressable
          onPress={() => setShowFilters(open => !open)}
          scaleTo={0.92}
          accessibilityRole="button"
          accessibilityLabel={pick(
            `Filter status verifikasi${extraFilterCount ? ', 1 aktif' : ''}`,
            `Verification status filter${extraFilterCount ? ', 1 active' : ''}`
          )}
          accessibilityState={{ expanded: showFilters }}
          style={[
            styles.filterToggle,
            {
              backgroundColor: showFilters || extraFilterCount > 0 ? theme.secondary : theme.card,
              borderColor: showFilters || extraFilterCount > 0 ? theme.primary : theme.input,
            },
          ]}
        >
          <Ionicons
            name="options-outline"
            size={20}
            color={showFilters || extraFilterCount > 0 ? theme.primary : theme.text}
          />
          {extraFilterCount > 0 ? (
            <View style={[styles.filterBadge, { backgroundColor: theme.primary }]}>
              <Text style={[styles.filterBadgeText, { color: theme.primaryForeground }]}>1</Text>
            </View>
          ) : null}
        </SpringPressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleTabsRow}>
        {(['all', 'provider', 'partner', 'admin'] as const).map((value) => {
          const selected = roleFilter === value;
          return (
            <SpringPressable
              key={value}
              onPress={() => changeFilter(setRoleFilter, value)}
              scaleTo={0.94}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.roleTab,
                {
                  backgroundColor: selected ? theme.primary : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.roleTabLabel,
                  { color: selected ? theme.primaryForeground : theme.text },
                ]}
              >
                {value === 'all' ? pick('Semua', 'All') : roleLabel(value, lang)}
              </Text>
            </SpringPressable>
          );
        })}
      </ScrollView>

      {showFilters ? (
        <View style={[styles.filterPanel, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.filterHeader}>
            <Text style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              {pick('STATUS VERIFIKASI', 'VERIFICATION STATUS')}
            </Text>
            {extraFilterCount > 0 ? (
              <SpringPressable
                onPress={() => changeFilter(setVerificationFilter, 'all')}
                scaleTo={0.92}
                accessibilityRole="button"
              >
                <Text style={[styles.resetText, { color: theme.primary }]}>{pick('Reset', 'Reset')}</Text>
              </SpringPressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {(
              [
                ['all', pick('Semua status', 'All statuses')],
                ['verified', pick('Terverifikasi', 'Verified')],
                ['unverified', pick('Belum terverifikasi', 'Unverified')],
              ] as const
            ).map(([value, label]) => (
              <Chip
                key={value}
                label={label}
                selected={verificationFilter === value}
                onPress={() => changeFilter(setVerificationFilter, value)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {!showFilters && verificationFilter !== 'all' ? (
        <View style={styles.activeFiltersBar}>
          <SpringPressable
            onPress={() => changeFilter(setVerificationFilter, 'all')}
            scaleTo={0.94}
            accessibilityRole="button"
            style={[styles.activeTag, { backgroundColor: theme.secondary }]}
          >
            <Text style={[styles.activeTagText, { color: theme.secondaryForeground }]}>
              {pick(
                `Status: ${verificationFilter === 'verified' ? 'Terverifikasi' : 'Belum terverifikasi'}`,
                `Status: ${verificationFilter === 'verified' ? 'Verified' : 'Unverified'}`
              )}
            </Text>
            <Ionicons name="close" size={14} color={theme.secondaryForeground} />
          </SpringPressable>
        </View>
      ) : null}

      {!loading && !loadError && totalCount > 0 ? (
        <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
          {pick(
            `Menampilkan ${visible.length.toLocaleString(locale)} dari ${totalCount.toLocaleString(locale)} pengguna`,
            `Showing ${visible.length.toLocaleString(locale)} of ${totalCount.toLocaleString(locale)} users`
          )}
        </Text>
      ) : null}

      {loading && !refreshing ? (
        <ListSkeleton />
      ) : loadError ? (
        <Text accessibilityRole="alert" style={{ color: theme.urgentInk }}>{loadError}</Text>
      ) : visible.length === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="people-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {pick('Tidak ada pengguna', 'No users found')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {pick(
                'Tidak ada akun yang cocok dengan filter atau pencarian Anda.',
                'No accounts match your current filter or search.'
              )}
            </Text>
          </View>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen
      title={pick('Pengguna', 'Users')}
      description={pick(
        'Pantau akun penyedia, mitra penyalur, dan status verifikasinya.',
        'Monitor food providers, distribution partners, and their verification status.'
      )}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />}
      list={{
        data: visible,
        renderItem: ({ item: user }) => {
          const role = ROLE[user.role];
          const busy = busyId === user.id;
          return (
            <Card key={user.id} style={styles.userCard}>
              <View style={styles.cardTop}>
                <View style={[styles.avatarBox, { backgroundColor: theme[role.bg] }]}>
                  <Ionicons name={role.icon} size={21} color={theme[role.ink]} />
                </View>
                <View style={styles.titleCopy}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                    {user.organization_name}
                  </Text>
                  <View style={styles.badges}>
                    <View style={[styles.pill, { backgroundColor: theme[role.bg] }]}>
                      <Text style={[styles.pillText, { color: theme[role.ink] }]}>
                        {roleLabel(user.role, lang)}
                      </Text>
                    </View>
                    {user.role === 'partner' ? (
                      <View
                        style={[
                          styles.pill,
                          { backgroundColor: user.is_verified ? theme.freshSoft : theme.urgentSoft },
                        ]}
                      >
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: user.is_verified ? theme.fresh : theme.urgent },
                          ]}
                        />
                        <Text
                          style={[
                            styles.pillText,
                            { color: user.is_verified ? theme.freshInk : theme.urgentInk },
                          ]}
                        >
                          {user.is_verified ? pick('Terverifikasi', 'Verified') : pick('Menunggu', 'Pending')}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              <View style={[styles.detailsBox, { borderTopColor: theme.border }]}>
                <View style={styles.detailRow}>
                  <Ionicons name="calendar-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    {user.organization_type ? orgTypeLabel(user.organization_type, lang) : pick('Tanpa jenis', 'No type')} · {pick(
                      `Bergabung ${formatDate(user.created_at, locale)}`,
                      `Joined ${formatDate(user.created_at, locale)}`
                    )}
                  </Text>
                </View>
                {user.address ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="location-outline" size={14} color={theme.textSecondary} />
                    <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={2}>
                      {user.address}
                    </Text>
                  </View>
                ) : null}
                {user.phone ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="call-outline" size={14} color={theme.textSecondary} />
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>{user.phone}</Text>
                  </View>
                ) : null}
              </View>

              {user.role === 'partner' || user.id !== session?.user.id ? (
                <View style={styles.actionsRow}>
                  {user.role === 'partner' ? (
                    <SpringPressable
                      onPress={() =>
                        Alert.alert(
                          user.is_verified
                            ? pick('Batalkan verifikasi?', 'Revoke verification?')
                            : pick('Verifikasi mitra?', 'Verify partner?'),
                          user.is_verified
                            ? pick(
                                `${user.organization_name} tidak lagi dapat mengklaim donasi setelah verifikasi dibatalkan.`,
                                `${user.organization_name} will no longer be able to claim donations after verification is revoked.`
                              )
                            : pick(
                                `${user.organization_name} akan dapat mengklaim donasi setelah diverifikasi.`,
                                `${user.organization_name} will be able to claim donations once verified.`
                              ),
                          [
                            { text: pick('Batal', 'Cancel'), style: 'cancel' },
                            {
                              text: user.is_verified
                                ? pick('Batalkan verifikasi', 'Revoke verification')
                                : pick('Verifikasi', 'Verify'),
                              style: user.is_verified ? 'destructive' : 'default',
                              onPress: () => verify(user, !user.is_verified),
                            },
                          ]
                        )
                      }
                      disabled={busy}
                      scaleTo={0.96}
                      haptic="impact"
                      accessibilityRole="button"
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: user.is_verified ? theme.destructiveSoft : theme.primary,
                          opacity: busy ? 0.5 : 1,
                        },
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator color={user.is_verified ? theme.destructiveInk : theme.primaryForeground} size="small" />
                      ) : (
                        <>
                          <Ionicons
                            name={user.is_verified ? 'close-circle-outline' : 'shield-checkmark-outline'}
                            size={16}
                            color={user.is_verified ? theme.destructiveInk : theme.primaryForeground}
                          />
                          <Text
                            style={[
                              styles.actionLabel,
                              { color: user.is_verified ? theme.destructiveInk : theme.primaryForeground },
                            ]}
                          >
                            {user.is_verified ? pick('Cabut verifikasi', 'Revoke') : pick('Verifikasi', 'Verify')}
                          </Text>
                        </>
                      )}
                    </SpringPressable>
                  ) : null}

                  {user.id !== session?.user.id ? (
                    <SpringPressable
                      onPress={() =>
                        Alert.alert(
                          pick(
                            `Ubah peran ${user.organization_name}?`,
                            `Change role for ${user.organization_name}?`
                          ),
                          pick(
                            'Pilih peran baru. Akun yang menjadi mitra harus diverifikasi ulang.',
                            'Choose a new role. Accounts switched to partner must be verified again.'
                          ),
                          [
                            { text: pick('Batal', 'Cancel'), style: 'cancel' },
                            ...(['provider', 'partner', 'admin'] as const)
                              .filter((nextRole) => nextRole !== user.role)
                              .map((nextRole) => ({
                                text: roleLabel(nextRole, lang),
                                onPress: () => changeRole(user, nextRole),
                              })),
                          ]
                        )
                      }
                      disabled={busy}
                      scaleTo={0.96}
                      haptic="impact"
                      accessibilityRole="button"
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: theme.muted,
                          borderColor: theme.border,
                          borderWidth: 1,
                          opacity: busy ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="swap-horizontal-outline" size={16} color={theme.text} />
                      <Text style={[styles.actionLabel, { color: theme.text }]}>
                        {busy ? pick('Memperbarui…', 'Updating…') : pick('Ubah peran', 'Change role')}
                      </Text>
                    </SpringPressable>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        },
        ListFooterComponent: (!loading || refreshing) && !loadError
          ? <Pagination page={page} size={PAGE_SIZE} total={totalCount} onChange={setPage} />
          : undefined,
      }}
    >
      {filters}
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  roleTabsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  roleTab: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  roleTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  filterPanel: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 12 },
  filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterSectionTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 11, letterSpacing: 0.7 },
  resetText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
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

  userCard: { padding: 15, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBox: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  titleCopy: { flex: 1, gap: 5 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8.5, paddingVertical: 3.5, borderRadius: 999 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  detailsBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 5 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  meta: { flex: 1, fontFamily, fontSize: 13, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  actionLabel: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});

const PAGE_SIZE = 10;
