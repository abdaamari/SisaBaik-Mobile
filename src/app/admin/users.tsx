import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type UserRow = {
  id: string;
  role: 'provider' | 'partner' | 'admin';
  organization_name: string;
  organization_type: string | null;
  is_verified: boolean;
  created_at: string;
};

const ROLE: Record<UserRow['role'], { label: string; bg: ThemeColor; ink: ThemeColor }> = {
  provider: { label: 'Penyedia', bg: 'secondary', ink: 'text' },
  partner: { label: 'Mitra', bg: 'soonSoft', ink: 'soonInk' },
  admin: { label: 'Admin', bg: 'muted', ink: 'textSecondary' },
};

export default function AdminUsers() {
  const theme = useTheme();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, role, organization_name, organization_type, is_verified, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      console.warn('Gagal memuat pengguna:', error.message);
      return;
    }
    setUsers((data ?? []) as UserRow[]);
  }, []);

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

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter((u) =>
      `${u.organization_name} ${u.organization_type ?? ''} ${u.role}`.toLowerCase().includes(term),
    );
  }, [users, search]);

  const verify = async (user: UserRow, verified: boolean) => {
    setBusyId(user.id);
    try {
      const { data, error } = await supabase.rpc('verify_profile', {
        p_profile_id: user.id,
        p_verified: verified,
      } as never);
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result && result.success === false) throw new Error(result.error || 'Gagal memverifikasi');
      setUsers((current) => current.map((u) => (u.id === user.id ? { ...u, is_verified: verified } : u)));
    } catch (error) {
      Alert.alert('Gagal memperbarui mitra', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen
      title="Pengguna"
      description="Pantau akun dan verifikasi mitra penyalur."
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}
    >
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Cari nama organisasi..."
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Cari pengguna"
        style={[styles.search, { color: theme.text, backgroundColor: theme.card, borderColor: theme.input }]}
      />

      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : visible.length === 0 ? (
        <Card>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>Tidak ada pengguna yang cocok.</Text>
        </Card>
      ) : (
        visible.map((user) => {
          const role = ROLE[user.role];
          const busy = busyId === user.id;
          return (
            <Card key={user.id}>
              <Text style={[styles.name, { color: theme.text }]}>{user.organization_name}</Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]}>
                {user.organization_type ?? 'Tanpa jenis'} · {new Date(user.created_at).toLocaleDateString('id-ID')}
              </Text>
              <View style={styles.badges}>
                <Text style={[styles.badge, { backgroundColor: theme[role.bg], color: theme[role.ink] }]}>{role.label}</Text>
                {user.role === 'partner' ? (
                  <Text style={[styles.badge, { backgroundColor: user.is_verified ? theme.secondary : theme.urgentSoft, color: user.is_verified ? theme.text : theme.urgentInk }]}>
                    {user.is_verified ? 'Terverifikasi' : 'Menunggu verifikasi'}
                  </Text>
                ) : null}
              </View>
              {user.role === 'partner' ? (
                <Pressable
                  onPress={() => verify(user, !user.is_verified)}
                  disabled={busy}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.button, { backgroundColor: user.is_verified ? theme.card : theme.primary, borderColor: theme.border, borderWidth: user.is_verified ? 1 : 0, opacity: busy ? 0.5 : pressed ? 0.85 : 1 }]}
                >
                  {busy ? <ActivityIndicator color={user.is_verified ? theme.text : theme.primaryForeground} /> : <Text style={[styles.buttonLabel, { color: user.is_verified ? theme.text : theme.primaryForeground }]}>{user.is_verified ? 'Batalkan verifikasi' : 'Verifikasi mitra'}</Text>}
                </Pressable>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { fontFamily, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  name: { fontFamily, fontSize: 17, fontWeight: '700' },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  badge: { fontFamily, borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  button: { borderRadius: 999, paddingVertical: Spacing.two, alignItems: 'center' },
  buttonLabel: { fontFamily, fontSize: 14, fontWeight: '700' },
});
