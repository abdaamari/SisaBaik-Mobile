import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand';
import { Pagination } from '@/components/pagination';
import { Card, Screen } from '@/components/screen';
import { NotificationListSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useLanguage } from '@/lib/i18n';
import { notificationDestination } from '@/lib/mobile-push';
import { useNotifications, type Notification } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

function notificationVisual(n: Notification): { icon: keyof typeof Ionicons.glyphMap; tone: 'primary' | 'fresh' | 'soon' } {
  const text = `${n.type ?? ''} ${n.title ?? ''}`.toLowerCase();
  if (text.includes('chat') || text.includes('pesan') || text.includes('message')) {
    return { icon: 'chatbubble-ellipses-outline', tone: 'primary' };
  }
  if (text.includes('reward') || text.includes('hadiah') || text.includes('poin') || text.includes('point')) {
    return { icon: 'gift-outline', tone: 'soon' };
  }
  if (
    text.includes('order') ||
    text.includes('pesanan') ||
    text.includes('klaim') ||
    text.includes('claim') ||
    text.includes('donasi') ||
    text.includes('donation')
  ) {
    return { icon: 'basket-outline', tone: 'fresh' };
  }
  return { icon: 'notifications-outline', tone: 'primary' };
}

export default function Notifications() {
  const { session, profile, status } = useAuth();
  const { markRead, unreadCount } = useNotifications();
  const { locale, pick } = useLanguage();
  const theme = useTheme();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const userId = session?.user.id;

  const dateTimeFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale]
  );

  const { data, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!userId) return { rows: [] as Notification[], total: 0 };
        const result = await supabase
          .from('notifications')
          .select('*', { count: 'exact' })
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1)
          .abortSignal(signal);
        if (result.error) throw new Error(result.error.message);
        return { rows: result.data as Notification[], total: result.count ?? 0 };
      },
      [page, userId]
    ),
    { rows: [] as Notification[], total: 0 }
  );

  const pending = loading && !refreshing;
  if (status === 'signedOut') return <Redirect href="/login" />;
  if (!profile) return null;

  const open = async (notification: Notification) => {
    try {
      await markRead([notification.id]);
      const destination = notificationDestination(profile.role, notification);
      if (destination) router.push(destination);
      else await refresh();
    } catch (cause) {
      Alert.alert(
        pick('Notifikasi gagal dibuka', 'Failed to open notification'),
        cause instanceof Error ? cause.message : pick('Coba lagi.', 'Please try again.')
      );
    }
  };

  return (
    <Screen
      title={pick('Notifikasi', 'Notifications')}
      description={
        unreadCount > 0
          ? pick(
              `${unreadCount} notifikasi belum dibaca.`,
              `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}.`
            )
          : pick('Semua notifikasi sudah terbaca.', 'All notifications have been read.')
      }
      back
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}
      list={{
        data: pending || error ? [] : data.rows,
        renderItem: ({ item: n }) => {
          const visual = notificationVisual(n);
          const bg =
            visual.tone === 'fresh'
              ? theme.freshSoft
              : visual.tone === 'soon'
                ? theme.soonSoft
                : theme.secondary;
          const ink =
            visual.tone === 'fresh'
              ? theme.freshInk
              : visual.tone === 'soon'
                ? theme.soonInk
                : theme.primary;

          return (
            <SpringPressable
              accessibilityRole="button"
              scaleTo={0.98}
              onPress={() => open(n)}
            >
              <Card
                style={[
                  styles.notifCard,
                  !n.read && { borderColor: theme.primary },
                ]}
              >
                <View style={styles.row}>
                  <View style={[styles.iconBox, { backgroundColor: bg }]}>
                    {visual.icon === 'basket-outline' ? (
                      <BrandMark size={20} color={ink} heartColor={bg} />
                    ) : (
                      <Ionicons name={visual.icon} size={19} color={ink} />
                    )}
                  </View>
                  <View style={styles.copy}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[
                          styles.title,
                          { color: theme.text },
                          n.read && styles.titleRead,
                        ]}
                        numberOfLines={2}
                      >
                        {n.title}
                      </Text>
                      {!n.read ? <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} /> : null}
                    </View>
                    <Text style={[styles.message, { color: theme.textSecondary }]}>{n.message}</Text>
                    <Text style={[styles.time, { color: theme.textSecondary }]}>
                      {dateTimeFormat.format(new Date(n.created_at))}
                    </Text>
                  </View>
                </View>
              </Card>
            </SpringPressable>
          );
        },
        ListFooterComponent: pending ? undefined : <Pagination page={page} total={data.total} onChange={setPage} />,
      }}
    >
      {data.total > 0 && unreadCount > 0 ? (
        <SpringPressable
          accessibilityRole="button"
          scaleTo={0.94}
          onPress={async () => {
            try {
              await markRead();
              await refresh();
            } catch {
              Alert.alert(
                pick('Gagal', 'Failed'),
                pick('Notifikasi belum ditandai dibaca.', 'Notifications could not be marked as read.')
              );
            }
          }}
          style={[styles.markAllBtn, { backgroundColor: theme.secondary }]}
        >
          <Ionicons name="checkmark-done-outline" size={17} color={theme.primary} />
          <Text style={[styles.markAllText, { color: theme.primary }]}>
            {pick('Tandai semua dibaca', 'Mark all as read')}
          </Text>
        </SpringPressable>
      ) : null}

      {pending ? (
        <NotificationListSkeleton />
      ) : error ? (
        <Text accessibilityRole="alert" style={{ color: theme.urgentInk }}>{error}</Text>
      ) : null}

      {!loading && !error && !data.rows.length ? (
        <Card>
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
              <Ionicons name="notifications-off-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {pick('Belum ada notifikasi', 'No notifications yet')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {pick(
                'Pembaruan donasi, pesanan, hadiah, dan pesan baru akan muncul di sini.',
                'Updates about donations, orders, rewards, and new messages will appear here.'
              )}
            </Text>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  markAllBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  markAllText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },
  notifCard: {
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
    lineHeight: 20,
  },
  titleRead: {
    fontFamily: jakartaFont('semibold'),
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  message: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 19,
  },
  time: {
    fontFamily,
    fontSize: 12,
    marginTop: 2,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
  },
  emptyBody: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 280,
  },
});
