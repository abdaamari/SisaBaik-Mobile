import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/form';
import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type Reward = { id: string; name: string; description: string | null; points_cost: number; stock: number; is_active: boolean };

export default function AdminRewards() {
  const theme = useTheme();
  const [rows, setRows] = useState<Reward[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Reward | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [pointsCost, setPointsCost] = useState('');
  const [stock, setStock] = useState('0');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('rewards').select('id, name, description, points_cost, stock, is_active').order('created_at', { ascending: false });
    if (error) {
      console.warn('Gagal memuat hadiah:', error.message);
      return;
    }
    setRows((data ?? []) as Reward[]);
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

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setPointsCost('');
    setStock('0');
    setFormOpen(true);
  };

  const openEdit = (reward: Reward) => {
    setEditing(reward);
    setName(reward.name);
    setDescription(reward.description ?? '');
    setPointsCost(String(reward.points_cost));
    setStock(String(reward.stock));
    setFormOpen(true);
  };

  const save = async () => {
    const points = Number(pointsCost);
    const qty = Number(stock);
    if (name.trim().length < 2 || !Number.isInteger(points) || points <= 0 || !Number.isInteger(qty) || qty < 0) {
      Alert.alert('Data belum valid', 'Nama minimal 2 karakter, biaya poin > 0, stok >= 0.');
      return;
    }
    setBusyId(editing?.id ?? 'new');
    try {
      const payload = { name: name.trim(), description: description.trim() || null, points_cost: points, stock: qty, is_active: true };
      const { error } = editing
        ? await supabase.from('rewards').update(payload).eq('id', editing.id)
        : await supabase.from('rewards').insert(payload);
      if (error) throw error;
      setFormOpen(false);
      await load();
    } catch (error) {
      Alert.alert('Gagal menyimpan hadiah', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (reward: Reward) => {
    setBusyId(reward.id);
    const { error } = await supabase.from('rewards').update({ is_active: !reward.is_active }).eq('id', reward.id);
    if (error) Alert.alert('Gagal memperbarui hadiah', error.message);
    else setRows((current) => current.map((r) => (r.id === reward.id ? { ...r, is_active: !reward.is_active } : r)));
    setBusyId(null);
  };

  const remove = (reward: Reward) => {
    Alert.alert('Hapus hadiah?', `"${reward.name}" akan dihapus.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setBusyId(reward.id);
          const { error } = await supabase.from('rewards').delete().eq('id', reward.id);
          if (error) Alert.alert('Gagal menghapus hadiah', error.message);
          else setRows((current) => current.filter((r) => r.id !== reward.id));
          setBusyId(null);
        },
      },
    ]);
  };

  return (
    <Screen title="Kelola hadiah" description="Tambah, ubah, atau nonaktifkan hadiah katalog." refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />}>
      <Pressable onPress={formOpen ? () => setFormOpen(false) : openCreate} accessibilityRole="button" style={({ pressed }) => [styles.primary, { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 }]}>
        <Text style={[styles.primaryLabel, { color: theme.primaryForeground }]}>{formOpen ? 'Tutup formulir' : 'Tambah hadiah'}</Text>
      </Pressable>

      {formOpen ? (
        <Card>
          <TextField label="Nama hadiah" value={name} onChangeText={setName} accessibilityLabel="Nama hadiah" placeholder="Contoh: Voucher makan" />
          <TextField label="Deskripsi (opsional)" value={description} onChangeText={setDescription} accessibilityLabel="Deskripsi" placeholder="Keterangan singkat" />
          <View style={styles.row}>
            <View style={styles.grow}><TextField label="Biaya poin" value={pointsCost} onChangeText={setPointsCost} accessibilityLabel="Biaya poin" keyboardType="number-pad" placeholder="100" /></View>
            <View style={styles.grow}><TextField label="Stok" value={stock} onChangeText={setStock} accessibilityLabel="Stok" keyboardType="number-pad" placeholder="0" /></View>
          </View>
          <Pressable onPress={save} disabled={busyId !== null} accessibilityRole="button" style={({ pressed }) => [styles.primary, { backgroundColor: theme.primary, opacity: busyId ? 0.5 : pressed ? 0.85 : 1 }]}>
            {busyId ? <ActivityIndicator color={theme.primaryForeground} /> : <Text style={[styles.primaryLabel, { color: theme.primaryForeground }]}>{editing ? 'Simpan perubahan' : 'Simpan hadiah'}</Text>}
          </Pressable>
        </Card>
      ) : null}

      {loading ? <ActivityIndicator color={theme.primary} /> : rows.length === 0 ? (
        <Card><Text style={[styles.meta, { color: theme.textSecondary }]}>Belum ada hadiah.</Text></Card>
      ) : rows.map((reward) => {
        const busy = busyId === reward.id;
        return (
          <Card key={reward.id}>
            <View style={styles.headerRow}>
              <Text style={[styles.name, { color: theme.text, flex: 1 }]}>{reward.name}</Text>
              <Text style={[styles.badge, { backgroundColor: reward.is_active ? theme.secondary : theme.urgentSoft, color: reward.is_active ? theme.text : theme.urgentInk }]}>{reward.is_active ? 'Aktif' : 'Nonaktif'}</Text>
            </View>
            {reward.description ? <Text style={[styles.meta, { color: theme.textSecondary }]}>{reward.description}</Text> : null}
            <Text style={[styles.meta, { color: theme.textSecondary }]}>{reward.points_cost} poin · stok {reward.stock}</Text>
            <View style={styles.actions}>
              <SmallButton label="Ubah" onPress={() => openEdit(reward)} disabled={busy} />
              <SmallButton label={reward.is_active ? 'Nonaktifkan' : 'Aktifkan'} onPress={() => toggleActive(reward)} disabled={busy} />
              <SmallButton label="Hapus" onPress={() => remove(reward)} disabled={busy} danger />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

function SmallButton({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.small, { backgroundColor: danger ? theme.urgentSoft : theme.card, borderColor: danger ? 'transparent' : theme.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
      <Text style={[styles.smallLabel, { color: danger ? theme.urgentInk : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: { borderRadius: 999, paddingVertical: Spacing.three, alignItems: 'center' },
  primaryLabel: { fontFamily, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', gap: Spacing.two },
  grow: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { fontFamily, fontSize: 17, fontWeight: '700' },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },
  badge: { fontFamily, borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  small: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  smallLabel: { fontFamily, fontSize: 13, fontWeight: '700' },
});
