import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import { useKeyboardVisible } from '@/components/role-tabs';
import { Card } from '@/components/screen';
import { fontFamily, jakartaFont, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getChatHistory, mergeMessages, type Message } from '@/lib/chat-history';
import { hapticImpact } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { useNotifications, type Notification } from '@/lib/notifications';
import { firstUnreadMessage, notificationData } from '@/lib/feature-rules';
import { useChatTyping } from '@/hooks/use-chat-typing';
import { NotificationBell } from './notification-bell';

export type ChatRole = 'provider' | 'partner' | 'admin';
type ThreadKind = 'donation' | 'provider_admin' | 'partner_admin';

type Thread = {
  id: string;
  kind: ThreadKind;
  donation_id: string | null;
  subject: string;
  last_message_at: string;
  provider_id: string | null;
  partner_id: string | null;
  requester_id: string | null;
};

type Profile = {
  id: string;
  full_name: string | null;
  organization_name: string | null;
  role: string;
  avatar_url: string | null;
};

const timeFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const clockFormat = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
const daySameYearFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const dayFullFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
function formatTime(value: string) {
  return timeFormat.format(new Date(value));
}
function formatClock(value: string) {
  return clockFormat.format(new Date(value));
}
function dayKey(value: string) {
  const d = new Date(value);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function formatDaySeparator(value: string) {
  const d = new Date(value);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86_400_000);
  if (diffDays === 0) return 'Hari ini';
  if (diffDays === 1) return 'Kemarin';
  return d.getFullYear() === now.getFullYear() ? daySameYearFormat.format(d) : dayFullFormat.format(d);
}

function otherParticipant(thread: Thread, userId: string) {
  if (thread.kind === 'donation') return userId === thread.provider_id ? thread.partner_id : thread.provider_id;
  if (userId === thread.requester_id) return null; // admin side
  return thread.requester_id;
}

function displayName(profile: Profile | undefined, thread: Thread, role: ChatRole) {
  if (thread.kind !== 'donation' && role !== 'admin') return 'Admin SisaBaik';
  if (!profile) return thread.kind === 'donation' ? 'Percakapan donasi' : 'Admin SisaBaik';
  return profile.full_name || profile.organization_name || (profile.role === 'admin' ? 'Admin SisaBaik' : 'Pengguna');
}

export function ChatInbox({ role }: { role: ChatRole }) {
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id;
  const focused = useIsFocused();
  const router = useRouter();
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const keyboardVisible = useKeyboardVisible();
  const reducedMotion = useReducedMotion();
  const { notifications, markRead } = useNotifications();
  const params = useLocalSearchParams<{ thread?: string; donation?: string }>();
  const requestedThreadId = typeof params.thread === 'string' ? params.thread : undefined;
  const requestedDonationId = typeof params.donation === 'string' ? params.donation : undefined;

  const [threads, setThreads] = useState<Thread[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const drafts = useRef(new Map<string, string>());
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [unreadSince, setUnreadSince] = useState<string | null>(null);
  const [liveDividerId, setLiveDividerId] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [olderBefore, setOlderBefore] = useState<Message | null>(null);
  const [messageError, setMessageError] = useState<{ text: string; before: Message | null } | null>(null);
  const latestSync = useRef<string | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const scrollToLatest = useRef(true);
  const nearBottom = useRef(true);
  const messageRequest = useRef<AbortController | null>(null);
  const threadRequest = useRef(0);
  const currentThread = useRef<string | null>(null);
  const sendLock = useRef(false);
  const pendingSeq = useRef(0);
  const skipAnimIds = useRef(new Set<string>());
  const [loadError, setLoadError] = useState<string | null>(null);
  const { typing, update: updateTyping, stop: stopTyping } = useChatTyping(activeThreadId);
  const unreadByThread = useMemo(() => {
    const groups = new Map<string, Notification[]>();
    for (const notification of notifications) {
      const id = notificationData(notification.data).chat_thread_id;
      if (notification.read || typeof id !== 'string') continue;
      const group = groups.get(id);
      if (group) group.push(notification);
      else groups.set(id, [notification]);
    }
    return groups;
  }, [notifications]);
  const unread = focused && activeThreadId ? unreadByThread.get(activeThreadId) : undefined;
  const unreadIds = unread?.map(n => n.id).join(',') ?? '';
  const firstUnreadAt = unread?.at(-1)?.created_at ?? null;
  if (unreadSince === null && firstUnreadAt) setUnreadSince(firstUnreadAt);
  useEffect(() => {
    if (!unreadIds) return;
    void markRead(unreadIds.split(',')).catch(() => setLoadError('Pesan belum ditandai dibaca. Coba buka percakapan kembali.'));
  }, [unreadIds, markRead]);

  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) ?? null, [threads, activeThreadId]);
  const dividerId = useMemo(() => firstUnreadMessage(messages, userId ?? '', unreadSince) ?? liveDividerId,
    [messages, userId, unreadSince, liveDividerId]);
  const selectThread = useCallback((id: string | null) => {
    if (currentThread.current === id) return;
    currentThread.current = id;
    messageRequest.current?.abort();
    latestSync.current = null;
    setMessages([]);
    setLoadingMessages(!!id);
    setOlderBefore(null);
    setMessageError(null);
    scrollToLatest.current = true;
    nearBottom.current = true;
    const saved = id ? drafts.current.get(id) ?? '' : '';
    setDraft(saved);
    setSelection({ start: saved.length, end: saved.length });
    setEmojiOpen(false);
    setUnreadSince(id ? unreadByThread.get(id)?.at(-1)?.created_at ?? null : null);
    setLiveDividerId(null);
    setActiveThreadId(id);
  }, [unreadByThread]);

  const loadThreads = useCallback(async () => {
    if (!userId) return;
    const request = ++threadRequest.current;
    try {
      let supportWarning: string | null = null;
      if (role !== 'admin') {
        const { error } = await supabase.rpc('get_or_create_support_chat');
        if (request !== threadRequest.current) return;
        if (error) supportWarning = `Chat bantuan belum tersedia: ${error.message}`;
      }
      const next: Thread[] = [];
      for (let offset = 0; ; offset += 100) {
        let query = supabase.from('chat_threads')
          .select('id, kind, donation_id, subject, last_message_at, provider_id, partner_id, requester_id')
          .order('last_message_at', { ascending: false }).order('id')
          .range(offset, offset + 99);
        query = role === 'admin'
          ? query.in('kind', ['provider_admin', 'partner_admin'])
          : query.or(`and(kind.eq.donation,${role}_id.eq.${userId}),and(kind.eq.${role}_admin,requester_id.eq.${userId})`);
        const { data, error } = await query;
        if (request !== threadRequest.current) return;
        if (error) throw new Error(error.message);
        next.push(...data as Thread[]);
        if (data.length < 100) break;
      }
      setThreads([...new Map(next.map(thread => [thread.id, thread])).values()]);
      const displayProfiles: Profile[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await supabase.rpc('get_chat_profiles').order('id').range(offset, offset + 99);
        if (request !== threadRequest.current) return;
        if (error) throw new Error(error.message);
        displayProfiles.push(...data as Profile[]);
        if (data.length < 100) break;
      }
      setProfiles(Object.fromEntries(displayProfiles.map(profile => [profile.id, profile])));
      setLoadError(supportWarning);
    } catch (cause) {
      if (request === threadRequest.current) setLoadError(cause instanceof Error ? cause.message : 'Percakapan gagal dimuat.');
    } finally {
      if (request === threadRequest.current) setLoadingThreads(false);
    }
  }, [role, userId]);

  useFocusEffect(useCallback(() => {
    const requested = requestedThreadId
      ? threads.find(t => t.id === requestedThreadId)
      : requestedDonationId ? threads.find(t => t.donation_id === requestedDonationId) : undefined;
    if (!requested) return;
    selectThread(requested.id);
    router.setParams({ thread: undefined, donation: undefined });
  }, [requestedThreadId, requestedDonationId, threads, selectThread, router]));

  useFocusEffect(useCallback(() => {
    let active = true;
    void loadThreads();
    const channel = supabase.channel(`mobile-inbox:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, payload => {
        if (!active) return;
        if (payload.eventType !== 'UPDATE') {
          void loadThreads();
          return;
        }
        const updated = payload.new as Thread;
        setThreads(current => current.map(t => t.id === updated.id ? updated : t)
          .sort((a, b) => Date.parse(b.last_message_at) - Date.parse(a.last_message_at) || a.id.localeCompare(b.id)));
      })
      .subscribe(status => { if (active && status === 'SUBSCRIBED') void loadThreads(); });
    return () => {
      active = false;
      threadRequest.current++;
      void supabase.removeChannel(channel);
    };
  }, [loadThreads, userId]));

  const loadMessages = useCallback(async (threadId: string, before: Message | null = null) => {
    if (currentThread.current !== threadId) return;
    messageRequest.current?.abort();
    const request = new AbortController();
    messageRequest.current = request;
    const since = before ? null : latestSync.current;
    setLoadingMessages(true);
    setMessageError(null);
    try {
      const page = await getChatHistory(supabase, threadId, request.signal, before, since);
      if (request.signal.aborted) return;
      if (!since) setOlderBefore(page.olderBefore);
      if (!before && page.messages.length) {
        latestSync.current = page.messages.at(-1)!.created_at;
        if (nearBottom.current && since !== latestSync.current) scrollToLatest.current = true;
      }
      page.messages.forEach((m) => skipAnimIds.current.add(m.id));
      setMessages(current => mergeMessages(current, page.messages));
    } catch (cause) {
      if (!request.signal.aborted) setMessageError({ text: cause instanceof Error ? cause.message : 'Pesan gagal dimuat.', before });
    } finally {
      if (!request.signal.aborted) setLoadingMessages(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!activeThreadId) {
      return;
    }
    let active = true;
    const initial = loadMessages(activeThreadId);

    const channel = supabase
      .channel(`chat-messages:${activeThreadId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${activeThreadId}` }, (payload) => {
        const incoming = payload.new as Message;
        if (!active || currentThread.current !== incoming.thread_id) return;
        if (incoming.sender_id !== userId) setLiveDividerId(current => current ?? incoming.id);
        scrollToLatest.current = nearBottom.current;
        setMessages(current => mergeMessages(current, [incoming]));
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') void initial.then(() => {
          if (active) void loadMessages(activeThreadId);
        });
      });

    return () => {
      active = false;
      messageRequest.current?.abort();
      stopTyping();
      supabase.removeChannel(channel);
    };
  }, [activeThreadId, loadMessages, stopTyping, userId]));

  const editDraft = (text: string) => {
    if (!activeThreadId) return;
    if (text) drafts.current.set(activeThreadId, text);
    else drafts.current.delete(activeThreadId);
    setDraft(text);
    updateTyping(text);
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || !activeThreadId || !userId || sendLock.current) return;
    if (body.length > 2000) {
      Alert.alert('Pesan terlalu panjang', 'Maksimal 2000 karakter.');
      return;
    }
    setSending(true);
    sendLock.current = true;
    hapticImpact();
    setEmojiOpen(false);
    const threadId = activeThreadId;
    pendingSeq.current += 1;
    const pendingId = `pending:${pendingSeq.current}`;
    scrollToLatest.current = true;
    const sentAt = new Date().toISOString().replace('Z', '+00:00');
    setMessages(current => [...current, { id: pendingId, thread_id: threadId, sender_id: userId, body, created_at: sentAt }]);
    editDraft('');
    setSelection({ start: 0, end: 0 });
    try {
      const { data, error } = await supabase.rpc('send_chat_message', { p_thread_id: threadId, p_body: body });
      if (error) throw error;
      if (!data) throw new Error('Server belum mengonfirmasi pesan.');
      skipAnimIds.current.add(data as string);
      if (currentThread.current === threadId) {
        setMessages(current => current.some(m => m.id === data)
          ? current.filter(m => m.id !== pendingId)
          : current.map(m => m.id === pendingId ? { ...m, id: data as string } : m));
      }
      setThreads(current => {
        const thread = current.find(t => t.id === threadId);
        if (!thread || thread.last_message_at >= sentAt) return current;
        return [{ ...thread, last_message_at: sentAt }, ...current.filter(t => t.id !== threadId)];
      });
    } catch (error) {
      drafts.current.set(threadId, draft);
      if (currentThread.current === threadId) {
        setMessages(current => current.filter(m => m.id !== pendingId));
        setDraft(draft);
        setSelection({ start: draft.length, end: draft.length });
      }
      Alert.alert('Pesan gagal dikirim', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setSending(false);
      sendLock.current = false;
    }
  };

  if (loadingThreads && !threads.length) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (activeThread) {
    const otherId = otherParticipant(activeThread, userId ?? '');
    const other = otherId ? profiles[otherId] : undefined;
    const title = activeThread.kind === 'donation' ? activeThread.subject : displayName(other, activeThread, role);

    return (
      <SafeAreaView
        edges={tabBarHeight > 0 ? ['top', 'left', 'right'] : undefined}
        style={[styles.safe, { backgroundColor: theme.background }]}
      >
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.chatHeader, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
            <Pressable
              onPress={() => selectThread(null)}
              accessibilityRole="button"
              accessibilityLabel="Kembali ke daftar pesan"
              style={({ pressed }) => [styles.back, { backgroundColor: theme.muted, opacity: pressed ? 0.75 : 1 }]}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </Pressable>
            <View style={[styles.chatHeaderAvatar, { backgroundColor: theme.secondary }]}>
              {other?.avatar_url ? (
                <Image source={other.avatar_url} cachePolicy="memory-disk" style={styles.chatHeaderAvatar} />
              ) : (
                <Ionicons
                  name={activeThread.kind === 'donation' ? 'basket-outline' : 'shield-checkmark-outline'}
                  size={18}
                  color={theme.primary}
                />
              )}
            </View>
            <View style={styles.chatHeaderText}>
              <Text numberOfLines={1} style={[styles.chatTitle, { color: theme.text }]}>{title}</Text>
              <Text style={[styles.chatMeta, { color: theme.textSecondary }]}>
                {activeThread.kind === 'donation' ? 'Chat donasi' : 'Chat bantuan Admin'}
              </Text>
            </View>
          </View>
          {loadError ? <Text accessibilityRole="alert" style={[styles.empty, { color: theme.urgentInk }]}>{loadError}</Text> : null}
          {messageError ? (
            <Pressable accessibilityRole="button" onPress={() => void loadMessages(activeThread.id, messageError.before)}>
              <Text style={[styles.empty, { color: theme.urgentInk }]}>{messageError.text} · Coba lagi</Text>
            </Pressable>
          ) : null}
          {typing ? <TypingIndicator /> : null}

          <View style={styles.messagesStage}>
            <ChatWallpaper />
            {loadingMessages && !messages.length ? (
              <View style={styles.center}><ActivityIndicator color={theme.primary} /></View>
            ) : (
              <FlatList
                key={activeThread.id}
                ref={listRef}
                data={messages}
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                onScrollBeginDrag={() => { scrollToLatest.current = false; }}
                onScroll={({ nativeEvent: e }) => {
                  nearBottom.current = e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 80;
                }}
                scrollEventThrottle={64}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.messages}
                maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
                onContentSizeChange={() => {
                  if (scrollToLatest.current) listRef.current?.scrollToEnd({ animated: false });
                  scrollToLatest.current = false;
                }}
                ListHeaderComponent={olderBefore ? (
                  <Pressable accessibilityRole="button" disabled={loadingMessages} onPress={() => {
                    scrollToLatest.current = false;
                    void loadMessages(activeThread.id, olderBefore);
                  }} style={{ padding: 14 }}>
                    <Text style={{ color: theme.primary }}>{loadingMessages ? 'Memuat…' : 'Muat pesan sebelumnya'}</Text>
                  </Pressable>
                ) : undefined}
                ListEmptyComponent={messageError ? undefined :
                  <Text style={[styles.empty, { color: theme.textSecondary }]}>Belum ada pesan. Mulai percakapan.</Text>
                }
                renderItem={({ item, index }) => {
                  const mine = item.sender_id === userId;
                  const sender = mine ? 'Anda' : profiles[item.sender_id]?.full_name || profiles[item.sender_id]?.organization_name ||
                    (activeThread.kind === 'donation' ? role === 'provider' ? 'Mitra penyalur' : 'Penyedia makanan' : role === 'admin' ? 'Pengguna' : 'Admin SisaBaik');
                  const showDate = index === 0 || dayKey(messages[index - 1].created_at) !== dayKey(item.created_at);
                  return (
                    <MessageBubble
                      message={item}
                      mine={mine}
                      sender={sender}
                      divider={item.id === dividerId}
                      dateLabel={showDate ? formatDaySeparator(item.created_at) : undefined}
                      animate={!skipAnimIds.current.has(item.id)}
                    />
                  );
                }}
              />
            )}
          </View>

          {emojiOpen ? (
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.duration(180)}
              exiting={reducedMotion ? undefined : FadeOutDown.duration(130)}
              style={[styles.emojiTray, { backgroundColor: theme.card, borderTopColor: theme.border }]}
            >
              {['😊', '😀', '😂', '❤️', '👍', '🙏', '🎉', '🤝', '🍱', '🍞', '🚚', '📍', '✅', '👋', '🥰', '😅'].map(emoji => (
                <Pressable key={emoji} disabled={sending} accessibilityRole="button" accessibilityLabel={`Tambahkan ${emoji}`} style={({ pressed }) => [styles.emojiButton, { transform: [{ scale: pressed ? 1.25 : 1 }] }]} onPress={() => {
                  const { start, end } = selection;
                  const next = draft.slice(0, start) + emoji + draft.slice(end);
                  if (next.length > 2000) return;
                  editDraft(next);
                  const cursor = start + emoji.length;
                  setSelection({ start: cursor, end: cursor });
                  inputRef.current?.focus();
                }}><Text style={styles.emoji}>{emoji}</Text></Pressable>
              ))}
            </Animated.View>
          ) : null}
          <View
            style={[
              styles.composer,
              {
                borderTopColor: theme.border,
                backgroundColor: theme.card,
                marginBottom: keyboardVisible ? 0 : tabBarHeight,
              },
            ]}
          >
            <Pressable accessibilityRole="button" accessibilityLabel="Pilih emoji" accessibilityState={{ expanded: emojiOpen, disabled: sending }} disabled={sending} onPress={() => setEmojiOpen(open => !open)} style={styles.emojiButton}>
              <Ionicons name="happy-outline" size={24} color={theme.text} />
            </Pressable>
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={editDraft}
              selection={selection}
              onSelectionChange={event => setSelection(event.nativeEvent.selection)}
              onBlur={stopTyping}
              editable={!sending}
              maxLength={2000}
              placeholder="Tulis pesan..."
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Tulis pesan"
              multiline
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={() => {
                if (!sending && draft.trim() !== '') void send();
              }}
              onKeyPress={(event) => {
                if (Platform.OS !== 'web') return;
                const nativeEvent = event.nativeEvent as { key?: string; shiftKey?: boolean };
                if (nativeEvent.key === 'Enter' && !nativeEvent.shiftKey) {
                  event.preventDefault();
                  if (!sending && draft.trim() !== '') void send();
                }
              }}
              style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.input }]}
            />
            <AnimatedSendButton
              onPress={send}
              sending={sending}
              disabled={sending || draft.trim() === ''}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={tabBarHeight > 0 ? ['top', 'left', 'right'] : undefined}
      style={[styles.safe, { backgroundColor: theme.background }]}
    >
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>Pesan</Text>
          <NotificationBell />
        </View>
        {loadError ? <Pressable accessibilityRole="button" onPress={loadThreads}><Text style={{ color: theme.urgentInk }}>{loadError} · Coba lagi</Text></Pressable> : null}
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          {role === 'admin' ? 'Percakapan bantuan dari provider dan mitra.' : 'Percakapan privat dengan mitra donasi dan Admin.'}
        </Text>
      </View>
      <FlatList
        data={threads}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, tabBarHeight > 0 ? { paddingBottom: 24 + tabBarHeight } : null]}
        ListEmptyComponent={
          <Card>
            <View style={styles.emptyBox}>
              <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
                <Ionicons name="chatbubbles-outline" size={26} color={theme.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Belum ada percakapan</Text>
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                {role === 'admin'
                  ? 'Percakapan bantuan dari provider dan mitra akan muncul di sini.'
                  : 'Buka detail donasi untuk menghubungi penyedia, atau mulai chat bantuan dengan Admin.'}
              </Text>
            </View>
          </Card>
        }
        renderItem={({ item }) => {
          const otherId = otherParticipant(item, userId ?? '');
          const other = otherId ? profiles[otherId] : undefined;
          const unreadCount = unreadByThread.get(item.id)?.length ?? 0;
          const title = item.kind === 'donation' ? item.subject : displayName(other, item, role);
          const subtitle = item.kind === 'donation' ? 'Chat donasi' : role === 'admin' ? displayName(other, item, role) : 'Admin SisaBaik';
          return (
            <Pressable
              onPress={() => selectThread(item.id)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.thread,
                {
                  backgroundColor: theme.card,
                  borderColor: unreadCount > 0 ? theme.primary : theme.border,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: theme.secondary }]}>
                {other?.avatar_url ? (
                  <Image source={other.avatar_url} cachePolicy="memory-disk" style={styles.avatar} />
                ) : (
                  <Ionicons
                    name={item.kind === 'donation' ? 'basket-outline' : 'chatbubble-ellipses-outline'}
                    size={21}
                    color={theme.primary}
                  />
                )}
              </View>
              <View style={styles.threadBody}>
                <View style={styles.threadTopRow}>
                  <Text numberOfLines={1} style={[styles.threadTitle, { color: theme.text }]}>{title}</Text>
                  <Text style={[styles.threadTime, { color: unreadCount > 0 ? theme.primary : theme.textSecondary }]}>
                    {formatTime(item.last_message_at)}
                  </Text>
                </View>
                <View style={styles.threadBottomRow}>
                  <View style={[styles.kindPill, { backgroundColor: theme.muted }]}>
                    <Text numberOfLines={1} style={[styles.kindPillText, { color: theme.textSecondary }]}>
                      {subtitle}
                    </Text>
                  </View>
                  {unreadCount > 0 ? (
                    <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
                      <Text style={[styles.unreadBadgeText, { color: theme.primaryForeground }]}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const BOWL_PATH =
  'M2 21Q2 19 4 19H40Q42 19 42 21C41 30 35 37 26 38H18C9 37 3 30 2 21ZM20 16C11 17 6 12 5 4Q19 3 20 16ZM23 16Q24 1 40 1Q40 16 23 16Z';
const HEART_PATH =
  'M22 34C20 32 14 29 15 25C16 22 20 22 22 25C24 22 28 22 29 25C30 29 24 32 22 34Z';

const ChatWallpaper = memo(function ChatWallpaper() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const markOpacity = isDark ? 0.065 : 0.055;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern
            id="sisabaik-chat-pattern"
            width={116}
            height={116}
            patternUnits="userSpaceOnUse"
          >
            <G transform="translate(14 14) rotate(-14 13 13) scale(0.56)" opacity={markOpacity}>
              <Path fill={theme.primary} d={BOWL_PATH} />
              <Path fill={theme.background} d={HEART_PATH} />
            </G>
            <G transform="translate(72 72) rotate(12 13 13) scale(0.56)" opacity={markOpacity}>
              <Path fill={theme.primary} d={BOWL_PATH} />
              <Path fill={theme.background} d={HEART_PATH} />
            </G>
            <Circle cx={88} cy={26} r={2.2} fill={theme.primary} fillOpacity={markOpacity * 0.85} />
            <Circle cx={30} cy={88} r={2.2} fill={theme.primary} fillOpacity={markOpacity * 0.85} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sisabaik-chat-pattern)" />
      </Svg>
    </View>
  );
});

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    if (reducedMotion) {
      translateY.set(0);
      opacity.set(0.8);
      return;
    }
    translateY.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(-4, { duration: 280, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }),
            withDelay(240, withTiming(0, { duration: 1 }))
          ),
          -1,
          false
        )
      )
    );
    opacity.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 280 }),
            withTiming(0.4, { duration: 280 }),
            withDelay(240, withTiming(0.4, { duration: 1 }))
          ),
          -1,
          false
        )
      )
    );
  }, [delay, reducedMotion, translateY, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  return <Animated.View style={[styles.typingDot, { backgroundColor: color }, animatedStyle]} />;
}

function TypingIndicator() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.duration(180)}
      exiting={reducedMotion ? undefined : FadeOutDown.duration(140)}
      style={[styles.typingPill, { backgroundColor: theme.secondary }]}
    >
      <View style={styles.typingDots}>
        <TypingDot delay={0} color={theme.primary} />
        <TypingDot delay={130} color={theme.primary} />
        <TypingDot delay={260} color={theme.primary} />
      </View>
      <Text style={[styles.typingText, { color: theme.secondaryForeground }]}>Sedang mengetik</Text>
    </Animated.View>
  );
}

function AnimatedSendButton({
  onPress,
  sending,
  disabled,
}: {
  onPress: () => void;
  sending: boolean;
  disabled: boolean;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const wasDisabled = useRef(disabled);

  useEffect(() => {
    if (!disabled && wasDisabled.current && !reducedMotion) {
      scale.set(
        withSequence(
          withTiming(1.12, { duration: 110, easing: Easing.out(Easing.cubic) }),
          withSpring(1, { damping: 12, stiffness: 280 })
        )
      );
    }
    wasDisabled.current = disabled;
  }, [disabled, reducedMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (disabled) return;
    scale.set(reducedMotion ? 0.96 : withTiming(0.86, { duration: 80 }));
  };

  const handlePressOut = () => {
    scale.set(reducedMotion ? 1 : withSpring(1, { damping: 13, stiffness: 300 }));
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Kirim pesan"
    >
      <Animated.View
        style={[
          styles.send,
          { backgroundColor: theme.primary, opacity: disabled ? 0.45 : 1 },
          animatedStyle,
        ]}
      >
        {sending ? (
          <ActivityIndicator color={theme.primaryForeground} size="small" />
        ) : (
          <Ionicons name="send" size={18} color={theme.primaryForeground} />
        )}
      </Animated.View>
    </Pressable>
  );
}

const MessageBubble = memo(function MessageBubble({ message, mine, sender, divider, dateLabel, animate }: {
  message: Message; mine: boolean; sender: string; divider: boolean; dateLabel?: string; animate: boolean;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const isPending = message.id.startsWith('pending:');
  const shouldAnimate = animate && !reducedMotion;

  const enterOpacity = useSharedValue(shouldAnimate ? 0 : 1);
  const enterY = useSharedValue(shouldAnimate ? 10 : 0);

  useEffect(() => {
    if (!shouldAnimate) {
      enterOpacity.set(1);
      enterY.set(0);
      return;
    }
    enterOpacity.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
    enterY.set(withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }));
  }, [shouldAnimate, enterOpacity, enterY]);

  const bubbleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.get(),
    transform: [{ translateY: enterY.get() }],
  }));

  return (
    <View>
      {dateLabel ? (
        <View style={styles.dateSeparatorWrap}>
          <View style={[styles.dateSeparatorPill, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.dateSeparatorText, { color: theme.textSecondary }]}>{dateLabel}</Text>
          </View>
        </View>
      ) : null}
      {divider ? (
        <Text
          accessibilityRole="header"
          style={[styles.unreadDivider, { color: theme.textSecondary, backgroundColor: theme.secondary }]}
        >
          Pesan baru
        </Text>
      ) : null}
      <Animated.View
        style={[
          styles.bubble,
          mine ? styles.bubbleMine : styles.bubbleOther,
          {
            backgroundColor: mine ? theme.primary : theme.card,
            borderColor: theme.border,
            borderWidth: mine ? 0 : StyleSheet.hairlineWidth,
          },
          bubbleAnimatedStyle,
        ]}
      >
        {!mine ? (
          <Text style={[styles.sender, { color: theme.textSecondary }]}>
            {sender}
          </Text>
        ) : null}
        <View style={styles.bubbleContentRow}>
          <Text selectable style={[styles.bubbleBody, { color: mine ? theme.primaryForeground : theme.text }]}>
            {message.body}
          </Text>
          <Text
            style={[
              styles.bubbleTime,
              { color: mine ? theme.primaryForeground : theme.textSecondary, opacity: mine ? 0.78 : 0.8 },
            ]}
          >
            {isPending ? '…' : formatClock(message.created_at)}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  header: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', padding: 20, gap: Spacing.two },
  title: { fontFamily: jakartaFont('extrabold'), fontSize: 28, lineHeight: 36, letterSpacing: -0.9 },
  description: { fontFamily, fontSize: 15, lineHeight: 22 },
  list: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', padding: 20, paddingTop: 0, gap: 12 },
  thread: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  threadBody: { flex: 1, gap: 6 },
  threadTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  threadBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  threadTitle: { flex: 1, fontFamily: jakartaFont('bold'), fontSize: 15.5, letterSpacing: -0.2 },
  threadTime: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  kindPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, maxWidth: '80%' },
  kindPillText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  unreadBadge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  unreadBadgeText: { fontFamily: jakartaFont('extrabold'), fontSize: 11.5 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chatHeaderAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chatHeaderText: { flex: 1, gap: 1 },
  chatTitle: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.2 },
  chatMeta: { fontFamily, fontSize: 12 },
  typingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  typingDots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  typingDot: { width: 6, height: 6, borderRadius: 3 },
  typingText: { fontFamily: jakartaFont('semibold'), fontSize: 12 },
  messagesStage: { flex: 1, position: 'relative' },
  messages: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', padding: 20, gap: Spacing.two, flexGrow: 1 },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 22,
    gap: 2,
  },
  bubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  bubbleContentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    columnGap: 8,
    rowGap: 2,
  },
  bubbleBody: { fontFamily, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  sender: { fontFamily: jakartaFont('bold'), fontSize: 11.5, marginBottom: 1 },
  unreadDivider: { fontFamily, fontSize: 12, textAlign: 'center', alignSelf: 'center', borderRadius: 12, overflow: 'hidden', paddingVertical: 6, paddingHorizontal: 14, marginVertical: 8 },
  dateSeparatorWrap: { alignItems: 'center', marginVertical: 8 },
  dateSeparatorPill: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  dateSeparatorText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  emojiTray: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  emojiButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  bubbleTime: { fontFamily, fontSize: 11, lineHeight: 16, marginBottom: 1 },
  composer: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, fontFamily, borderWidth: 1, borderRadius: 20, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 15, maxHeight: 120 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
