import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useImperativeHandle, useState, type Ref } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { fontFamily, jakartaFont } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hapticSelection } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { PrimaryButton, TextField } from './form';
import { Card } from './screen';
import { useToast } from './toast';

type Review = {
  id: string;
  partner_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  profiles: { organization_name: string } | null;
};

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatDate(value: string) {
  return dateFormat.format(new Date(value));
}

const RATING_LABELS = ['', 'Kurang baik', 'Cukup', 'Baik', 'Sangat baik', 'Luar biasa'];

export function Reviews({
  donationId,
  providerId,
  ref,
}: {
  donationId: string;
  providerId: string;
  ref: Ref<() => Promise<void>>;
}) {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const theme = useTheme();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const { data, loading, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const [reviews, order] = await Promise.all([
          supabase
            .from('reviews')
            .select('id, partner_id, rating, comment, created_at, profiles!reviews_partner_id_fkey(organization_name)')
            .eq('donation_id', donationId)
            .order('created_at', { ascending: false })
            .abortSignal(signal),
          userId && profile?.role === 'partner'
            ? supabase
                .from('orders')
                .select('id')
                .eq('donation_id', donationId)
                .eq('partner_id', userId)
                .eq('status', 'completed')
                .limit(1)
                .abortSignal(signal)
            : null,
        ]);
        if (reviews.error) throw new Error(reviews.error.message);
        if (order?.error) throw new Error(order.error.message);
        return { reviews: reviews.data as unknown as Review[], completed: !!order?.data.length };
      },
      [donationId, userId, profile?.role]
    ),
    { reviews: [] as Review[], completed: false }
  );

  useImperativeHandle(ref, () => refresh, [refresh]);

  const submit = async () => {
    if (!session || saving || !data.completed || rating < 1 || rating > 5) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('reviews').insert({
        donation_id: donationId,
        provider_id: providerId,
        partner_id: session.user.id,
        rating,
        comment: comment.trim() || null,
      });
      if (error) {
        throw new Error(
          error.code === '23505' ? 'Anda sudah memberikan ulasan untuk donasi ini.' : error.message
        );
      }
      setComment('');
      setRating(0);
      await refresh();
      toast.show({ title: 'Ulasan tersimpan', message: 'Terima kasih atas penilaian Anda.' });
    } catch (cause) {
      Alert.alert('Gagal mengirim ulasan', cause instanceof Error ? cause.message : 'Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const average = data.reviews.length
    ? (data.reviews.reduce((sum, r) => sum + r.rating, 0) / data.reviews.length).toFixed(1)
    : null;
  const canSubmit = data.completed && !data.reviews.some(r => r.partner_id === session?.user.id) && !error;

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Ionicons name="star" size={18} color={theme.soon} />
          <Text style={[styles.title, { color: theme.text }]}>Ulasan donasi</Text>
        </View>
        {average ? (
          <View style={[styles.avgPill, { backgroundColor: theme.soonSoft }]}>
            <Ionicons name="star" size={13} color={theme.soon} />
            <Text style={[styles.avgText, { color: theme.soonInk }]}>
              {average} ({data.reviews.length})
            </Text>
          </View>
        ) : null}
      </View>

      {error ? (
        <View style={styles.errorGroup}>
          <Text style={[styles.meta, { color: theme.urgentInk }]}>{error}</Text>
          <PrimaryButton label="Muat ulang ulasan" variant="outline" onPress={refresh} />
        </View>
      ) : null}

      {!loading && !error && !data.reviews.length ? (
        <Text style={[styles.meta, { color: theme.textSecondary }]}>
          Belum ada ulasan untuk donasi ini.
        </Text>
      ) : null}

      {data.reviews.length > 0 ? (
        <View style={styles.list}>
          {data.reviews.map((review, index) => {
            const reviewer = review.profiles?.organization_name ?? 'Mitra';
            return (
              <View
                key={review.id}
                style={[
                  styles.reviewItem,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: 12 },
                ]}
              >
                <View style={styles.reviewTop}>
                  <View style={[styles.avatar, { backgroundColor: theme.secondary }]}>
                    <Text style={[styles.avatarText, { color: theme.primary }]}>
                      {reviewer.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.reviewHeadCopy}>
                    <Text style={[styles.reviewerName, { color: theme.text }]} numberOfLines={1}>
                      {reviewer}
                    </Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map(n => (
                        <Ionicons
                          key={n}
                          name={n <= review.rating ? 'star' : 'star-outline'}
                          size={13.5}
                          color={n <= review.rating ? theme.soon : theme.border}
                        />
                      ))}
                      <Text style={[styles.dateText, { color: theme.textSecondary }]}>
                        · {formatDate(review.created_at)}
                      </Text>
                    </View>
                  </View>
                </View>
                {review.comment ? (
                  <Text style={[styles.comment, { color: theme.text }]}>{review.comment}</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {canSubmit ? (
        <View style={[styles.formBox, { borderTopColor: theme.border }]}>
          <Text style={[styles.formTitle, { color: theme.text }]}>Beri penilaian Anda</Text>
          <View style={styles.pickerRow}>
            {[1, 2, 3, 4, 5].map(value => {
              const active = value <= rating;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={`${value} bintang`}
                  accessibilityState={{ selected: rating === value }}
                  onPress={() => {
                    hapticSelection();
                    setRating(value);
                  }}
                  style={({ pressed }) => [
                    styles.starBtn,
                    {
                      backgroundColor: active ? theme.soonSoft : theme.muted,
                      transform: [{ scale: pressed ? 0.92 : 1 }],
                    },
                  ]}
                >
                  <Ionicons
                    name={active ? 'star' : 'star-outline'}
                    size={24}
                    color={active ? theme.soon : theme.textSecondary}
                  />
                </Pressable>
              );
            })}
          </View>
          {rating > 0 ? (
            <Text style={[styles.ratingHint, { color: theme.soonInk }]}>
              {RATING_LABELS[rating]}
            </Text>
          ) : null}
          <TextField
            label="Komentar (opsional)"
            value={comment}
            onChangeText={setComment}
            placeholder="Bagaimana kualitas makanan dan proses penjemputannya?"
            maxLength={2000}
            multiline
          />
          <PrimaryButton label="Kirim ulasan" onPress={submit} loading={saving} disabled={!rating || saving} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleGroup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontFamily: jakartaFont('extrabold'), fontSize: 17, letterSpacing: -0.3 },
  avgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  avgText: { fontFamily: jakartaFont('extrabold'), fontSize: 12.5 },
  errorGroup: { gap: 10 },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },

  list: { gap: 12 },
  reviewItem: { gap: 8 },
  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: jakartaFont('extrabold'), fontSize: 15 },
  reviewHeadCopy: { flex: 1, gap: 2 },
  reviewerName: { fontFamily: jakartaFont('bold'), fontSize: 14.5 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  dateText: { fontFamily, fontSize: 12, marginLeft: 4 },
  comment: { fontFamily, fontSize: 14, lineHeight: 20 },

  formBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, gap: 12 },
  formTitle: { fontFamily: jakartaFont('bold'), fontSize: 15 },
  pickerRow: { flexDirection: 'row', gap: 8 },
  starBtn: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingHint: { fontFamily: jakartaFont('bold'), fontSize: 13, marginTop: -4 },
});
