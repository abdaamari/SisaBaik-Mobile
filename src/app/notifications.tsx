import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand';
import { Pagination } from '@/components/pagination';
import { Card, Screen } from '@/components/screen';
import { NotificationListSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useLanguage } from '@/lib/i18n';
import { notificationDestination } from '@/lib/mobile-push';
import { isNotificationForRole, useNotifications, type Notification } from '@/lib/notifications';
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

type ListRow =
  | { kind: 'header'; id: string; label: string; count: number }
  | { kind: 'item'; id: string; notification: Notification };

function dayBucket(iso: string): 'today' | 'yesterday' | 'earlier' {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  if (ts >= startOfToday) return 'today';
  if (ts >= startOfYesterday) return 'yesterday';
  return 'earlier';
}

export default function Notifications() {
  const { session, profile, status } = useAuth();
  const { markRead, unreadCount } = useNotifications();
  const { locale, pick } = useLanguage();
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const [page, setPage] = useState(1);
  const userId = session?.user.id;
  const role = profile?.role;
  const [loadedUserId, setLoadedUserId] = useState(userId);
  if (loadedUserId !== userId) {
    setLoadedUserId(userId);
    setPage(1);
  }

  const { dateTimeFormat, timeOnlyFormat } = useMemo(
    () => ({
      dateTimeFormat: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      timeOnlyFormat: new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }),
    [locale]
  );

  const { data, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!userId || !role) return { rows: [] as Notification[], total: 0 };
        const result = await supabase
          .from('notifications')
          .select('*', { count: 'exact' })
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id')
          .range((page - 1) * 20, page * 20 - 1)
          .abortSignal(signal);
        if (result.error) throw new Error(result.error.message);
        const scoped = (result.data as Notification[]).filter((n) => isNotificationForRole(role, n));
        return { rows: scoped, total: result.count ?? scoped.length };
      },
      [page, userId, role]
    ),
    { rows: [] as Notification[], total: 0 }
  );

  const pending = loading && !refreshing;
  const groupedRows = useMemo<ListRow[]>(() => {
    if (pending || error || !data.rows.length) return [];
    const buckets: Record<'today' | 'yesterday' | 'earlier', Notification[]> = {
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const row of data.rows) {
      buckets[dayBucket(row.created_at)].push(row);
    }
    const order: { key: 'today' | 'yesterday' | 'earlier'; label: string }[] = [
      { key: 'today', label: pick('Hari ini', 'Today') },
      { key: 'yesterday', label: pick('Kemarin', 'Yesterday') },
      { key: 'earlier', label: pick('Sebelumnya', 'Earlier') },
    ];
    const out: ListRow[] = [];
    for (const section of order) {
      const items = buckets[section.key];
      if (!items.length) continue;
      out.push({
        kind: 'header',
        id: `hdr:${section.key}`,
        label: section.label,
        count: items.length,
      });
      for (const n of items) {
        out.push({ kind: 'item', id: n.id, notification: n });
      }
    }
    return out;
  }, [pending, error, data.rows, pick]);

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
      back
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />}
      list={{
        data: groupedRows,
        renderItem: ({ item }) => {
          if (item.kind === 'header') {
            return (
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionHeaderText, { color: theme.textSecondary }]}>
                  {item.label}
                </Text>
                <View style={[styles.sectionCountPill, { backgroundColor: theme.muted }]}>
                  <Text style={[styles.sectionCountText, { color: theme.textSecondary }]}>
                    {item.count}
                  </Text>
                </View>
              </View>
            );
          }

          const n = item.notification;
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
          const isToday = dayBucket(n.created_at) === 'today';
          const timeText = isToday
            ? timeOnlyFormat.format(new Date(n.created_at))
            : dateTimeFormat.format(new Date(n.created_at));

          return (
            <SpringPressable
              accessibilityRole="button"
              scaleTo={0.98}
              onPress={() => open(n)}
            >
              <Card
                style={[
                  styles.notifCard,
                  isDark ? styles.cardShadowDark : styles.cardShadowLight,
                  n.read && styles.notifCardRead,
                ]}
              >
                {!n.read ? (
                  <View style={[styles.unreadBar, { backgroundColor: theme.primary }]} />
                ) : null}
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
                      <View style={styles.timeMeta}>
                        <Text style={[styles.time, { color: !n.read ? theme.primary : theme.textSecondary }]}>
                          {timeText}
                        </Text>
                        {!n.read ? <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} /> : null}
                      </View>
                    </View>
                    {n.message ? (
                      <Text style={[styles.message, { color: theme.textSecondary }]}>{n.message}</Text>
                    ) : null}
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
        <View style={styles.topActionRow}>
          <View style={[styles.unreadSummaryPill, { backgroundColor: theme.secondary }]}>
            <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />
            <Text style={[styles.unreadSummaryText, { color: theme.primary }]}>
              {pick(`${unreadCount} belum dibaca`, `${unreadCount} unread`)}
            </Text>
          </View>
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
            style={[styles.markAllBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Ionicons name="checkmark-done-outline" size={16} color={theme.primary} />
            <Text style={[styles.markAllText, { color: theme.primary }]}>
              {pick('Tandai dibaca', 'Mark all read')}
            </Text>
          </SpringPressable>
        </View>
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
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  unreadSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  unreadSummaryText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  markAllText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    paddingBottom: 2,
    paddingHorizontal: 2,
  },
  sectionHeaderText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12.5,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  sectionCountPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  sectionCountText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11,
  },
  notifCard: {
    padding: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  notifCardRead: {
    opacity: 0.84,
  },
  cardShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#10347A',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 2 },
      default: { boxShadow: '0 3px 12px rgba(16, 52, 122, 0.05)' },
    }),
  },
  cardShadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.25,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 3 },
      default: { boxShadow: '0 3px 12px rgba(0, 0, 0, 0.25)' },
    }),
  },
  unreadBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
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
    marginTop: 1,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 14.5,
    lineHeight: 20,
  },
  titleRead: {
    fontFamily: jakartaFont('semibold'),
  },
  timeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  message: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 19,
  },
  time: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 11.5,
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
