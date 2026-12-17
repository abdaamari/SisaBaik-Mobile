import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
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

import { ConfirmSheet } from '@/components/confirm-sheet';
import { SearchField, TextField } from '@/components/form';
import { Pagination } from '@/components/pagination';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { searchFilter } from '@/lib/feature-rules';
import { useLanguage } from '@/lib/i18n';
import { pickImage, uploadImage } from '@/lib/images';
import { supabase } from '@/lib/supabase';

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  stock: number;
  is_active: boolean;
  image_url: string | null;
};

export default function AdminRewards() {
  const theme = useTheme();
  const { locale, pick } = useLanguage();
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Reward | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Reward | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [pointsCost, setPointsCost] = useState('');
  const [stock, setStock] = useState('0');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [image, setImage] = useState<string | null>(null);
  const [replacingImage, setReplacingImage] = useState(false);
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof pickImage>>>(null);

  const { data, loading, refreshing, error, refresh: load } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        let query = supabase
          .from('rewards')
          .select('id, name, description, points_cost, stock, is_active, image_url', { count: 'exact' })
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1);
        if (search.trim()) query = query.or(searchFilter(['name', 'description'], search));
        if (statusFilter !== 'all') query = query.eq('is_active', statusFilter === 'active');
        const result = await query.abortSignal(signal);
        if (result.error) throw new Error(result.error.message);
        return { rows: result.data as Reward[], total: result.count ?? 0 };
      },
      [page, search, statusFilter]
    ),
    { rows: [] as Reward[], total: 0 }
  );

  const pending = loading && !refreshing;

  const openCreate = () => {
    setPhoto(null);
    setEditing(null);
    setName('');
    setDescription('');
    setPointsCost('');
    setStock('0');
    setImage(null);
    setReplacingImage(false);
    setFormOpen(true);
  };

  const openEdit = (reward: Reward) => {
    setPhoto(null);
    setEditing(reward);
    setName(reward.name);
    setDescription(reward.description ?? '');
    setPointsCost(String(reward.points_cost));
    setStock(String(reward.stock));
    setImage(reward.image_url);
    setReplacingImage(false);
    setFormOpen(true);
  };

  const save = async () => {
    if (busyId || !session) return;
    const points = Number(pointsCost);
    const qty = Number(stock);
    if (name.trim().length < 2 || !Number.isInteger(points) || points <= 0 || !Number.isInteger(qty) || qty < 0) {
      Alert.alert(
        pick('Data belum valid', 'Invalid input'),
        pick(
          'Nama minimal 2 karakter, biaya poin > 0, stok >= 0.',
          'Name must be at least 2 characters, points cost > 0, and stock >= 0.'
        )
      );
      return;
    }
    setBusyId(editing?.id ?? 'new');
    let uploadedPath: string | null = null;
    try {
      let imageUrl = replacingImage ? null : editing?.image_url ?? null;
      if (photo && replacingImage) {
        const uploaded = await uploadImage(photo, `${session.user.id}/rewards`);
        uploadedPath = uploaded.path;
        imageUrl = uploaded.url;
      }
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        points_cost: points,
        stock: qty,
        is_active: editing?.is_active ?? true,
        image_url: imageUrl,
      };
      const result = editing
        ? await supabase.from('rewards').update(payload).eq('id', editing.id).select('id').single()
        : await supabase.from('rewards').insert(payload).select('id').single();
      const { error } = result;
      if (error) throw error;
      uploadedPath = null;
      setFormOpen(false);
      setReplacingImage(false);
      setImage(null);
      setEditing(null);
      await load();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from('donation-images').remove([uploadedPath]);
      Alert.alert(
        pick('Gagal menyimpan hadiah', 'Failed to save reward'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (reward: Reward) => {
    setBusyId(reward.id);
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ is_active: !reward.is_active })
        .eq('id', reward.id)
        .select('id')
        .single();
      if (error) throw error;
      await load();
    } catch (error) {
      Alert.alert(
        pick('Gagal memperbarui hadiah', 'Failed to update reward'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const performDelete = async (reward: Reward) => {
    setBusyId(reward.id);
    try {
      const { error } = await supabase.from('rewards').delete().eq('id', reward.id).select('id').single();
      if (error) throw error;
      setDeleteTarget(null);
      await load();
      const imagePath = reward.image_url?.split('/donation-images/')[1];
      if (imagePath) {
        const { error: imageError } = await supabase.storage
          .from('donation-images')
          .remove([decodeURIComponent(imagePath)]);
        if (imageError) console.warn('Gagal menghapus foto hadiah:', imageError.message);
      }
    } catch (error) {
      Alert.alert(
        pick('Gagal menghapus hadiah', 'Failed to delete reward'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const header = (
    <>
      <SpringPressable
        onPress={formOpen ? () => setFormOpen(false) : openCreate}
        scaleTo={0.96}
        haptic={formOpen ? true : 'impact'}
        accessibilityRole="button"
        style={
          formOpen
            ? [
                styles.backBtn,
                { borderColor: theme.border, backgroundColor: theme.card },
              ]
            : [
                styles.primaryBtn,
                { backgroundColor: theme.primary },
              ]
        }
      >
        <Ionicons
          name={formOpen ? 'arrow-back' : 'add'}
          size={18}
          color={formOpen ? theme.text : theme.primaryForeground}
        />
        <Text
          style={[
            styles.primaryBtnText,
            { color: formOpen ? theme.text : theme.primaryForeground },
          ]}
        >
          {formOpen ? pick('Kembali ke daftar hadiah', 'Back to rewards list') : pick('Tambah hadiah', 'Add reward')}
        </Text>
      </SpringPressable>

      {formOpen ? (
        <Card style={styles.formCard}>
          {image ? (
            <Image source={{ uri: image }} contentFit="cover" style={styles.preview} />
          ) : null}
          <View style={styles.photoActions}>
            <SpringPressable
              scaleTo={0.94}
              accessibilityRole="button"
              onPress={async () => {
                try {
                  const selected = await pickImage();
                  if (selected) {
                    setPhoto(selected);
                    setImage(selected.uri);
                    setReplacingImage(true);
                  }
                } catch (cause) {
                  Alert.alert(
                    pick('Foto tidak valid', 'Invalid photo'),
                    cause instanceof Error ? cause.message : pick('Coba lagi.', 'Please try again.')
                  );
                }
              }}
              style={[
                styles.photoBtn,
                { backgroundColor: theme.secondary },
              ]}
            >
              <Ionicons name="image-outline" size={16} color={theme.primary} />
              <Text style={[styles.photoBtnText, { color: theme.primary }]}>
                {image ? pick('Ganti foto', 'Change photo') : pick('Tambah foto', 'Add photo')}
              </Text>
            </SpringPressable>

            {image ? (
              <SpringPressable
                scaleTo={0.94}
                accessibilityRole="button"
                onPress={() => {
                  setPhoto(null);
                  setImage(null);
                  setReplacingImage(true);
                }}
                style={[
                  styles.photoBtn,
                  { backgroundColor: theme.urgentSoft },
                ]}
              >
                <Ionicons name="trash-outline" size={16} color={theme.urgentInk} />
                <Text style={[styles.photoBtnText, { color: theme.urgentInk }]}>
                  {pick('Hapus foto', 'Remove photo')}
                </Text>
              </SpringPressable>
            ) : null}
          </View>

          <TextField
            label={pick('Nama hadiah', 'Reward name')}
            value={name}
            onChangeText={setName}
            accessibilityLabel={pick('Nama hadiah', 'Reward name')}
            placeholder={pick('Contoh: Voucher makan', 'e.g., Meal voucher')}
          />
          <TextField
            label={pick('Deskripsi (opsional)', 'Description (optional)')}
            value={description}
            onChangeText={setDescription}
            accessibilityLabel={pick('Deskripsi', 'Description')}
            placeholder={pick('Keterangan singkat', 'Short description')}
            multiline
          />
          <View style={styles.row}>
            <View style={styles.grow}>
              <TextField
                label={pick('Biaya poin', 'Points cost')}
                value={pointsCost}
                onChangeText={setPointsCost}
                accessibilityLabel={pick('Biaya poin', 'Points cost')}
                keyboardType="number-pad"
                placeholder="100"
              />
            </View>
            <View style={styles.grow}>
              <TextField
                label={pick('Stok', 'Stock')}
                value={stock}
                onChangeText={setStock}
                accessibilityLabel={pick('Stok', 'Stock')}
                keyboardType="number-pad"
                placeholder="0"
              />
            </View>
          </View>

          <SpringPressable
            onPress={save}
            disabled={busyId !== null}
            scaleTo={0.96}
            haptic="impact"
            accessibilityRole="button"
            style={[
              styles.primaryBtn,
              { backgroundColor: theme.primary, opacity: busyId !== null ? 0.6 : 1 },
            ]}
          >
            {busyId !== null ? (
              <ActivityIndicator color={theme.primaryForeground} size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={19} color={theme.primaryForeground} />
                <Text style={[styles.primaryBtnText, { color: theme.primaryForeground }]}>
                  {editing ? pick('Simpan perubahan', 'Save changes') : pick('Simpan hadiah', 'Save reward')}
                </Text>
              </>
            )}
          </SpringPressable>
        </Card>
      ) : (
        <>
          <SearchField
            label={pick('Cari hadiah', 'Search rewards')}
            value={search}
            onSearch={value => { setSearch(value); setPage(1); }}
            placeholder={pick('Cari nama atau deskripsi hadiah...', 'Search reward name or description...')}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
            {(['all', 'active', 'inactive'] as const).map(value => {
              const selected = statusFilter === value;
              return (
                <SpringPressable
                  key={value}
                  onPress={() => { setStatusFilter(value); setPage(1); }}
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
                  <Text
                    style={[
                      styles.statusTabLabel,
                      { color: selected ? theme.primaryForeground : theme.text },
                    ]}
                  >
                    {value === 'all'
                      ? pick('Semua', 'All')
                      : value === 'active'
                        ? pick('Aktif', 'Active')
                        : pick('Nonaktif', 'Inactive')}
                  </Text>
                </SpringPressable>
              );
            })}
          </ScrollView>

          {!pending && !error && data.total > 0 ? (
            <Text style={[styles.resultMeta, { color: theme.textSecondary }]}>
              {pick(
                `Menampilkan ${data.rows.length.toLocaleString(locale)} dari ${data.total.toLocaleString(locale)} hadiah`,
                `Showing ${data.rows.length.toLocaleString(locale)} of ${data.total.toLocaleString(locale)} rewards`
              )}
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
                  <Ionicons name="gift-outline" size={26} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {pick('Belum ada hadiah', 'No rewards yet')}
                </Text>
                <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
                  {pick(
                    'Tambahkan hadiah pertama ke katalog dengan tombol di atas.',
                    'Add your first reward to the catalog using the button above.'
                  )}
                </Text>
              </View>
            </Card>
          ) : null}
        </>
      )}
    </>
  );

  return (
    <Screen
      title={
        formOpen
          ? editing
            ? pick('Ubah hadiah', 'Edit reward')
            : pick('Tambah hadiah', 'Add reward')
          : pick('Kelola hadiah', 'Manage rewards')
      }
      description={
        formOpen
          ? pick(
              'Lengkapi detail hadiah yang dapat ditukarkan dengan poin.',
              'Complete the details for a reward redeemable with points.'
            )
          : pick(
              'Tambah, ubah, atau nonaktifkan hadiah katalog.',
              'Add, edit, or deactivate catalog rewards.'
            )
      }
      refreshControl={
        formOpen
          ? undefined
          : <RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.primary} />
      }
      list={
        formOpen
          ? undefined
          : {
              data: pending || error ? [] : data.rows,
              ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
              renderItem: ({ item: reward }) => {
                const busy = busyId === reward.id;
                return (
                  <Card key={reward.id} style={styles.rewardCard}>
                    <View style={styles.cardTop}>
                      {reward.image_url ? (
                        <Image
                          source={reward.image_url}
                          cachePolicy="memory-disk"
                          contentFit="cover"
                          style={styles.thumb}
                        />
                      ) : (
                        <View style={[styles.thumbPlaceholder, { backgroundColor: theme.secondary }]}>
                          <Ionicons name="gift-outline" size={26} color={theme.primary} />
                        </View>
                      )}

                      <View style={styles.copy}>
                        <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                          {reward.name}
                        </Text>
                        {reward.description ? (
                          <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={2}>
                            {reward.description}
                          </Text>
                        ) : null}

                        <View style={styles.pillsRow}>
                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: reward.is_active ? theme.freshSoft : theme.urgentSoft },
                            ]}
                          >
                            <View
                              style={[
                                styles.statusDot,
                                { backgroundColor: reward.is_active ? theme.fresh : theme.urgent },
                              ]}
                            />
                            <Text
                              style={[
                                styles.statusText,
                                { color: reward.is_active ? theme.freshInk : theme.urgentInk },
                              ]}
                            >
                              {reward.is_active ? pick('Aktif', 'Active') : pick('Nonaktif', 'Inactive')}
                            </Text>
                          </View>
                          <View style={[styles.infoPill, { backgroundColor: theme.secondary }]}>
                            <Text style={[styles.infoPillText, { color: theme.secondaryForeground }]}>
                              {reward.points_cost.toLocaleString(locale)} {pick('poin', 'points')}
                            </Text>
                          </View>
                          <View style={[styles.infoPill, { backgroundColor: theme.muted }]}>
                            <Text style={[styles.infoPillText, { color: theme.text }]}>
                              {pick('Stok', 'Stock')} {reward.stock.toLocaleString(locale)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={[styles.actionsRow, { borderTopColor: theme.border }]}>
                      <SpringPressable
                        onPress={() => openEdit(reward)}
                        disabled={busy}
                        scaleTo={0.94}
                        accessibilityRole="button"
                        style={[
                          styles.smallBtn,
                          { backgroundColor: theme.muted, borderColor: theme.border, opacity: busy ? 0.5 : 1 },
                        ]}
                      >
                        <Ionicons name="create-outline" size={15} color={theme.text} />
                        <Text style={[styles.smallBtnText, { color: theme.text }]}>{pick('Ubah', 'Edit')}</Text>
                      </SpringPressable>

                      <SpringPressable
                        onPress={() => toggleActive(reward)}
                        disabled={busy}
                        scaleTo={0.94}
                        haptic="impact"
                        accessibilityRole="button"
                        style={[
                          styles.smallBtn,
                          { backgroundColor: theme.muted, borderColor: theme.border, opacity: busy ? 0.5 : 1 },
                        ]}
                      >
                        <Ionicons
                          name={reward.is_active ? 'pause-circle-outline' : 'play-circle-outline'}
                          size={15}
                          color={theme.primary}
                        />
                        <Text style={[styles.smallBtnText, { color: theme.primary }]}>
                          {reward.is_active ? pick('Nonaktifkan', 'Deactivate') : pick('Aktifkan', 'Activate')}
                        </Text>
                      </SpringPressable>

                      <SpringPressable
                        onPress={() => setDeleteTarget(reward)}
                        disabled={busy}
                        scaleTo={0.94}
                        haptic="impact"
                        accessibilityRole="button"
                        style={[
                          styles.smallBtn,
                          { backgroundColor: theme.urgentSoft, borderColor: theme.urgentSoft, opacity: busy ? 0.5 : 1 },
                        ]}
                      >
                        <Ionicons name="trash-outline" size={15} color={theme.urgentInk} />
                        <Text style={[styles.smallBtnText, { color: theme.urgentInk }]}>{pick('Hapus', 'Delete')}</Text>
                      </SpringPressable>
                    </View>
                  </Card>
                );
              },
            }
      }
    >
      {header}

      <ConfirmSheet
        visible={deleteTarget !== null}
        tone="danger"
        icon="trash-outline"
        title={pick('Hapus hadiah ini?', 'Delete this reward?')}
        subtitle={
          deleteTarget
            ? `${deleteTarget.name} · ${deleteTarget.points_cost.toLocaleString(locale)} ${pick('poin', 'points')}`
            : undefined
        }
        bullets={[
          {
            icon: 'alert-circle-outline',
            text: pick(
              'Hadiah akan dihapus permanen dari katalog SisaBaik.',
              'This reward will be permanently deleted from the SisaBaik catalog.'
            ),
          },
        ]}
        confirmLabel={pick('Ya, hapus hadiah', 'Yes, delete reward')}
        cancelLabel={pick('Batal', 'Cancel')}
        loading={busyId !== null}
        onConfirm={() => {
          if (deleteTarget) void performDelete(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 48,
    borderRadius: 15,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    borderRadius: 15,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: Spacing.three,
  },
  primaryBtnText: { fontFamily: jakartaFont('bold'), fontSize: 15 },

  formCard: { gap: 14 },
  preview: { width: '100%', height: 164, borderRadius: 14 },
  photoActions: { flexDirection: 'row', gap: 8 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
  },
  photoBtnText: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },

  statusRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  statusTab: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusTabLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  resultMeta: { fontFamily: jakartaFont('semibold'), fontSize: 12.5, marginBottom: -4 },

  rewardCard: { padding: 14, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 70, height: 70, borderRadius: 15 },
  thumbPlaceholder: { width: 70, height: 70, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 5 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.3 },
  meta: { fontFamily, fontSize: 13, lineHeight: 18 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 1 },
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
  infoPill: { paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: 999 },
  infoPillText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  actionsRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    flexDirection: 'row',
    gap: 7,
  },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 8,
  },
  smallBtnText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
