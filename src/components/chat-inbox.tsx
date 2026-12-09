import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

import { Card } from '@/components/screen';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export type ChatRole = 'provider' | 'partner' | 'admin';
type ThreadKind = 'donation' | 'provider_admin' | 'partner_admin';

type Thread = {
  id: string;
  kind: ThreadKind;
  subject: string;
  last_message_at: string;
  provider_id: string | null;
  partner_id: string | null;
  requester_id: string | null;
};

type Message = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  organization_name: string | null;
  role: string;
};

function formatTime(value: string) {
  return new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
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
  const params = useLocalSearchParams<{ thread?: string }>();
  const requestedThreadId = typeof params.thread === 'string' ? params.thread : undefined;

  const [threads, setThreads] = useState<Thread[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) ?? null, [threads, activeThreadId]);

  const loadThreads = useCallback(async () => {
    if (!userId) return;
    let supportId: string | null = null;
    if (role !== 'admin') {
      const { data, error } = await supabase.rpc('get_or_create_support_chat');
      if (!error) supportId = data as string;
    }

    let donationThreads: Thread[] = [];
    if (role !== 'admin') {
      const column = role === 'provider' ? 'provider_id' : 'partner_id';
      const { data, error } = await supabase
        .from('chat_threads')
        .select('id, kind, subject, last_message_at, provider_id, partner_id, requester_id')
        .eq('kind', 'donation')
        .eq(column, userId)
        .order('last_message_at', { ascending: false });
      if (!error && data) donationThreads = data as Thread[];
    }

    const supportQuery = supabase
      .from('chat_threads')
      .select('id, kind, subject, last_message_at, provider_id, partner_id, requester_id')
      .in('kind', role === 'admin' ? ['provider_admin', 'partner_admin'] : [role === 'provider' ? 'provider_admin' : 'partner_admin'])
      .order('last_message_at', { ascending: false });

    const { data: supportThreads } = role === 'admin'
      ? await supportQuery
      : await supportQuery.eq('requester_id', userId);

    const next = [...((supportThreads ?? []) as Thread[]), ...donationThreads].sort(
      (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime(),
    );
    setThreads(next);

    const { data: profileData } = await supabase.rpc('get_chat_profiles');
    if (Array.isArray(profileData)) {
      setProfiles(Object.fromEntries((profileData as Profile[]).map((p) => [p.id, p])));
    }

    const preferred = requestedThreadId && next.some((t) => t.id === requestedThreadId)
      ? requestedThreadId
      : supportId
        ? next.find((t) => t.id === supportId)?.id
        : undefined;
    setActiveThreadId((current) => (current && next.some((t) => t.id === current) ? current : preferred ?? next[0]?.id ?? null));
  }, [requestedThreadId, role, userId]);

  useEffect(() => {
    let active = true;
    setLoadingThreads(true);
    loadThreads().finally(() => {
      if (active) setLoadingThreads(false);
    });
    return () => {
      active = false;
    };
  }, [loadThreads]);

  const loadMessages = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    const { data, error } = await supabase
      .from('chat_messages')
      .select('id, thread_id, sender_id, body, created_at')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true });
    if (!error && data) setMessages(data as Message[]);
    setLoadingMessages(false);
  }, []);

  useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      return;
    }
    loadMessages(activeThreadId);

    const channel = supabase
      .channel(`chat-messages:${activeThreadId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${activeThreadId}` }, (payload) => {
        const incoming = payload.new as Message;
        setMessages((current) => (current.some((m) => m.id === incoming.id) ? current : [...current, incoming]));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeThreadId, loadMessages]);

  const send = async () => {
    const body = draft.trim();
    if (!body || !activeThreadId || sending) return;
    if (body.length > 2000) {
      Alert.alert('Pesan terlalu panjang', 'Maksimal 2000 karakter.');
      return;
    }
    setSending(true);
    try {
      const { data, error } = await supabase.rpc('send_chat_message', { p_thread_id: activeThreadId, p_body: body });
      if (error) throw error;
      setDraft('');
      // Realtime akan menambah pesan; fallback kalau realtime lambat.
      if (data) {
        await loadMessages(activeThreadId);
      }
      loadThreads();
    } catch (error) {
      Alert.alert('Pesan gagal dikirim', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setSending(false);
    }
  };

  if (loadingThreads) {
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
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.chatHeader, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
            <Pressable onPress={() => setActiveThreadId(null)} accessibilityRole="button" accessibilityLabel="Kembali ke daftar pesan" style={styles.back}>
              <Ionicons name="arrow-back-outline" size={22} color={theme.text} />
            </Pressable>
            <View style={styles.chatHeaderText}>
              <Text numberOfLines={1} style={[styles.chatTitle, { color: theme.text }]}>{title}</Text>
              <Text style={[styles.chatMeta, { color: theme.textSecondary }]}>
                {activeThread.kind === 'donation' ? 'Chat donasi' : 'Chat bantuan Admin'}
              </Text>
            </View>
          </View>

          {loadingMessages ? (
            <View style={styles.center}><ActivityIndicator color={theme.primary} /></View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.messages}
              onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
              ListEmptyComponent={
                <Text style={[styles.empty, { color: theme.textSecondary }]}>Belum ada pesan. Mulai percakapan.</Text>
              }
              renderItem={({ item }) => {
                const mine = item.sender_id === userId;
                return (
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, { backgroundColor: mine ? theme.primary : theme.card, borderColor: theme.border }]}>
                    <Text style={[styles.bubbleBody, { color: mine ? theme.primaryForeground : theme.text }]}>{item.body}</Text>
                    <Text style={[styles.bubbleTime, { color: mine ? theme.primaryForeground : theme.textSecondary, opacity: mine ? 0.8 : 1 }]}>
                      {formatTime(item.created_at)}
                    </Text>
                  </View>
                );
              }}
            />
          )}

          <View style={[styles.composer, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Tulis pesan..."
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Tulis pesan"
              multiline
              style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.input }]}
            />
            <Pressable
              onPress={send}
              disabled={sending || draft.trim() === ''}
              accessibilityRole="button"
              accessibilityLabel="Kirim pesan"
              style={({ pressed }) => [styles.send, { backgroundColor: theme.primary, opacity: sending || draft.trim() === '' ? 0.5 : pressed ? 0.85 : 1 }]}
            >
              {sending ? <ActivityIndicator color={theme.primaryForeground} /> : <Ionicons name="send" size={18} color={theme.primaryForeground} />}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Pesan</Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          {role === 'admin' ? 'Percakapan bantuan dari provider dan mitra.' : 'Percakapan privat dengan mitra donasi dan Admin.'}
        </Text>
      </View>
      <FlatList
        data={threads}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Card>
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {role === 'admin'
                ? 'Belum ada percakapan bantuan.'
                : 'Belum ada percakapan. Untuk chat donasi, buka detail donasi lalu hubungi penyedia (tersedia di web; tombol mobile menyusul). Chat bantuan Admin dibuat otomatis.'}
            </Text>
          </Card>
        }
        renderItem={({ item }) => {
          const otherId = otherParticipant(item, userId ?? '');
          const other = otherId ? profiles[otherId] : undefined;
          const title = item.kind === 'donation' ? item.subject : displayName(other, item, role);
          const subtitle = item.kind === 'donation' ? 'Chat donasi' : role === 'admin' ? displayName(other, item, role) : 'Admin SisaBaik';
          return (
            <Pressable
              onPress={() => setActiveThreadId(item.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.thread, { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.avatar, { backgroundColor: theme.secondary }]}>
                <Ionicons name={item.kind === 'donation' ? 'basket-outline' : 'chatbubble-ellipses-outline'} size={18} color={theme.text} />
              </View>
              <View style={styles.threadBody}>
                <Text numberOfLines={1} style={[styles.threadTitle, { color: theme.text }]}>{title}</Text>
                <Text numberOfLines={1} style={[styles.threadMeta, { color: theme.textSecondary }]}>
                  {subtitle} · {formatTime(item.last_message_at)}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  header: { padding: Spacing.four, gap: Spacing.two },
  title: { fontFamily, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.6 },
  description: { fontFamily, fontSize: 16, lineHeight: 24 },
  list: { padding: Spacing.four, paddingTop: 0, gap: Spacing.two },
  thread: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  threadBody: { flex: 1, gap: 2 },
  threadTitle: { fontFamily, fontSize: 15, fontWeight: '700' },
  threadMeta: { fontFamily, fontSize: 12 },
  empty: { fontFamily, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { padding: Spacing.two },
  chatHeaderText: { flex: 1 },
  chatTitle: { fontFamily, fontSize: 16, fontWeight: '700' },
  chatMeta: { fontFamily, fontSize: 12 },
  messages: { padding: Spacing.three, gap: Spacing.two, flexGrow: 1 },
  bubble: { maxWidth: '82%', padding: Spacing.three, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  bubbleBody: { fontFamily, fontSize: 15, lineHeight: 22 },
  bubbleTime: { fontFamily, fontSize: 11, alignSelf: 'flex-end' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two, padding: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, fontFamily, borderWidth: 1, borderRadius: 20, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 15, maxHeight: 120 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
