import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  Extrapolation,
  FadeInDown,
  FadeOutDown,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import { BrandMark } from '@/components/brand';
import { setTabBarHidden } from '@/components/role-tabs';
import { Card } from '@/components/screen';
import { ChatInboxSkeleton, ChatMessagesSkeleton } from '@/components/skeletons';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getChatHistory, mergeMessages, type Message } from '@/lib/chat-history';
import { hapticImpact, hapticSelection } from '@/lib/haptics';
import { roleLabel, useLanguage, type Language } from '@/lib/i18n';
import { IMAGE_BUCKET, pickImage, uploadImage, type PickedImage } from '@/lib/images';
import { supabase } from '@/lib/supabase';
import { useNotifications, type Notification } from '@/lib/notifications';
import { firstUnreadMessage, notificationData } from '@/lib/feature-rules';
import { useChatTyping } from '@/hooks/use-chat-typing';
import { AppBackground } from './app-background';
import { NotificationBell } from './notification-bell';
import { PhotoLightbox } from './photo-lightbox';
import { useToast } from './toast';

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
  username?: string | null;
  full_name: string | null;
  organization_name: string | null;
  role: string;
  avatar_url: string | null;
};

type ThreadPreview = {
  thread_id: string;
  sender_id: string;
  body: string;
  image_url: string | null;
  created_at: string;
};

function makeFormatters(locale: 'id-ID' | 'en-US') {
  return {
    time: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    clock: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    daySameYear: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
    dayFull: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
  };
}
function dayKey(value: string) {
  const d = new Date(value);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function formatDaySeparator(
  value: string,
  lang: Language,
  daySameYearFormat: Intl.DateTimeFormat,
  dayFullFormat: Intl.DateTimeFormat
) {
  const d = new Date(value);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86_400_000);
  if (diffDays === 0) return lang === 'en' ? 'Today' : 'Hari ini';
  if (diffDays === 1) return lang === 'en' ? 'Yesterday' : 'Kemarin';
  return d.getFullYear() === now.getFullYear() ? daySameYearFormat.format(d) : dayFullFormat.format(d);
}

function otherParticipant(thread: Thread, userId: string) {
  if (thread.kind === 'donation') return userId === thread.provider_id ? thread.partner_id : thread.provider_id;
  if (userId === thread.requester_id) return null; // admin side
  return thread.requester_id;
}

function resolveOtherProfile(
  thread: Thread,
  userId: string,
  role: ChatRole,
  profiles: Record<string, Profile>,
  preferredAdminId?: string
): Profile | undefined {
  const otherId = otherParticipant(thread, userId);
  if (otherId) return profiles[otherId];
  if (thread.kind !== 'donation' && role !== 'admin') {
    if (preferredAdminId && profiles[preferredAdminId]?.role === 'admin') {
      return profiles[preferredAdminId];
    }
    return Object.values(profiles).find((p) => p.role === 'admin');
  }
  return undefined;
}

function profileDisplayName(profile: Profile | undefined, fallback: string) {
  const uname = profile?.username?.trim();
  if (uname) return uname.startsWith('@') ? uname : `@${uname}`;
  return profile?.full_name || profile?.organization_name || fallback;
}

function threadFallbackName(thread: Thread, role: ChatRole, lang: Language) {
  if (thread.kind !== 'donation') {
    return role === 'admin'
      ? lang === 'en'
        ? 'User'
        : 'Pengguna'
      : lang === 'en'
        ? 'SisaBaik Admin'
        : 'Admin SisaBaik';
  }
  return role === 'provider' ? roleLabel('partner', lang) : roleLabel('provider', lang);
}

function threadContextLabel(thread: Thread, role: ChatRole, lang: Language) {
  if (thread.kind === 'donation') return thread.subject || (lang === 'en' ? 'Donation chat' : 'Chat donasi');
  if (role === 'admin') {
    return thread.kind === 'provider_admin'
      ? lang === 'en'
        ? 'Provider Support'
        : 'Bantuan Penyedia'
      : lang === 'en'
        ? 'Partner Support'
        : 'Bantuan Mitra';
  }
  return lang === 'en' ? 'Admin Support Chat' : 'Chat bantuan Admin';
}

function profileInitial(label: string) {
  const clean = label.replace(/^@+/, '').trim();
  return clean ? clean.slice(0, 1).toUpperCase() : '?';
}

function formatThreadPreview(preview: ThreadPreview | undefined, userId: string, lang: Language) {
  if (!preview) return lang === 'en' ? 'No messages yet' : 'Belum ada pesan';
  const prefix = preview.sender_id === userId ? (lang === 'en' ? 'You: ' : 'Anda: ') : '';
  const cleaned = preview.body.replace(/\s+/g, ' ').trim();
  if (preview.image_url) {
    const caption = cleaned === '📷' ? '' : cleaned;
    return prefix + (caption ? `📷 ${caption}` : lang === 'en' ? '📷 Photo' : '📷 Foto');
  }
  if (!cleaned) {
    return prefix + (lang === 'en' ? '🚫 This message was deleted' : '🚫 Pesan ini telah dihapus');
  }
  return prefix + cleaned;
}

export function ChatInbox({ role }: { role: ChatRole }) {
  const theme = useTheme();
  const { lang, locale, pick } = useLanguage();
  const formatters = useMemo(() => makeFormatters(locale), [locale]);
  const { session } = useAuth();
  const userId = session?.user.id;
  const focused = useIsFocused();
  const router = useRouter();
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const reducedMotion = useReducedMotion();
  const { width: screenWidth } = useWindowDimensions();
  const roomProgress = useSharedValue(0);
  const [closingRoom, setClosingRoom] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const { notifications, markRead } = useNotifications();
  const toast = useToast();
  const params = useLocalSearchParams<{ thread?: string; donation?: string }>();
  const requestedThreadId = typeof params.thread === 'string' ? params.thread : undefined;
  const requestedDonationId = typeof params.donation === 'string' ? params.donation : undefined;

  const [threads, setThreads] = useState<Thread[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pullProgress = useSharedValue(0);
  const isDraggingInbox = useRef(false);
  const pullArmed = useRef(false);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [previews, setPreviews] = useState<Record<string, ThreadPreview>>({});
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const drafts = useRef(new Map<string, string>());
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<PickedImage | null>(null);
  const [lightbox, setLightbox] = useState<{ uri: string; caption?: string } | null>(null);
  const [unreadSince, setUnreadSince] = useState<string | null>(null);
  const [liveDividerId, setLiveDividerId] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [composerFocused, setComposerFocused] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [olderBefore, setOlderBefore] = useState<Message | null>(null);
  const [messageError, setMessageError] = useState<{ text: string; before: Message | null } | null>(null);
  const latestSync = useRef<string | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const nearBottom = useRef(true);
  const messageRequest = useRef<AbortController | null>(null);
  const threadRequest = useRef(0);
  const currentThread = useRef<string | null>(null);
  const sendLock = useRef(false);
  const pendingSeq = useRef(0);
  const skipAnimIds = useRef(new Set<string>());
  const stableKeys = useRef(new Map<string, string>());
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
    void markRead(unreadIds.split(',')).catch(() =>
      setLoadError(
        pick(
          'Pesan belum ditandai dibaca. Coba buka percakapan kembali.',
          'Messages could not be marked as read. Try reopening the conversation.'
        )
      )
    );
  }, [unreadIds, markRead, pick]);

  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) ?? null, [threads, activeThreadId]);
  const invertedMessages = useMemo(() => [...messages].reverse(), [messages]);
  const filteredThreads = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return threads;
    return threads.filter((thread) => {
      const other = resolveOtherProfile(thread, userId ?? '', role, profiles);
      return [
        other?.username,
        other?.full_name,
        other?.organization_name,
        thread.subject,
        threadContextLabel(thread, role, lang),
        previews[thread.id]?.body,
      ].some((field) => field?.toLowerCase().includes(term));
    });
  }, [threads, searchQuery, userId, role, profiles, previews, lang]);
  const handleCopyMessage = useCallback(async (body: string) => {
    hapticImpact();
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(body);
        toast.show({ title: pick('Pesan disalin', 'Message copied'), tone: 'success' });
        return;
      } catch {
        // fallback below
      }
    }
    await Share.share({ message: body }).catch(() => {});
  }, [toast, pick]);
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
    nearBottom.current = true;
    setShowScrollToLatest(false);
    const saved = id ? drafts.current.get(id) ?? '' : '';
    setDraft(saved);
    setSelection({ start: saved.length, end: saved.length });
    setEmojiOpen(false);
    setAttachOpen(false);
    setPendingPhoto(null);
    setUnreadSince(id ? unreadByThread.get(id)?.at(-1)?.created_at ?? null : null);
    setLiveDividerId(null);
    setClosingRoom(false);
    setActiveThreadId(id);
    if (id) {
      if (reducedMotion) {
        roomProgress.set(1);
      } else {
        roomProgress.set(0);
        roomProgress.set(withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }));
      }
    } else {
      roomProgress.set(0);
    }
  }, [unreadByThread, reducedMotion, roomProgress]);

  const finishCloseRoom = useCallback(() => {
    selectThread(null);
  }, [selectThread]);

  const closeRoom = useCallback(() => {
    if (!currentThread.current || closingRoom) return;
    Keyboard.dismiss();
    setClosingRoom(true);
    setEmojiOpen(false);
    setAttachOpen(false);
    if (reducedMotion) {
      roomProgress.set(0);
      finishCloseRoom();
      return;
    }
    roomProgress.set(
      withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }, (done) => {
        if (done) scheduleOnRN(finishCloseRoom);
      })
    );
  }, [closingRoom, finishCloseRoom, reducedMotion, roomProgress]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !activeThreadId || !focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRoom();
      return true;
    });
    return () => sub.remove();
  }, [activeThreadId, focused, closeRoom]);

  const inboxLayerStyle = useAnimatedStyle(() => {
    const p = roomProgress.get();
    if (p <= 0.001) return { opacity: 1, transform: [{ translateX: 0 }] };
    return {
      opacity: 1 - p * 0.14,
      transform: [{ translateX: -p * screenWidth * 0.22 }],
    };
  });

  const roomLayerStyle = useAnimatedStyle(() => {
    const p = roomProgress.get();
    return {
      opacity: interpolate(p, [0, 0.18, 1], [0.72, 1, 1], Extrapolation.CLAMP),
      transform: [{ translateX: (1 - p) * screenWidth }],
    };
  });

  const loadThreads = useCallback(async () => {
    if (!userId) return;
    const request = ++threadRequest.current;
    try {
      let supportWarning: string | null = null;
      if (role !== 'admin') {
        const { error } = await supabase.rpc('get_or_create_support_chat');
        if (request !== threadRequest.current) return;
        if (error) {
          supportWarning = pick(
            `Chat bantuan belum tersedia: ${error.message}`,
            `Support chat is not available yet: ${error.message}`
          );
        }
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
      const deduped = new Map<string, Thread>();
      for (const thread of next) {
        const key =
          thread.kind === 'donation' && thread.provider_id && thread.partner_id
            ? `pair:${thread.provider_id}:${thread.partner_id}`
            : `id:${thread.id}`;
        if (!deduped.has(key)) deduped.set(key, thread);
      }
      setThreads([...deduped.values()]);
      const displayProfiles: Profile[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await supabase.rpc('get_chat_profiles_v2').order('id').range(offset, offset + 99);
        if (request !== threadRequest.current) return;
        if (error) throw new Error(error.message);
        displayProfiles.push(...data as Profile[]);
        if (data.length < 100) break;
      }
      setProfiles(Object.fromEntries(displayProfiles.map(profile => [profile.id, profile])));
      const { data: previewRows } = await supabase.rpc('get_chat_thread_previews');
      if (request !== threadRequest.current) return;
      if (Array.isArray(previewRows)) {
        setPreviews(Object.fromEntries((previewRows as ThreadPreview[]).map((p) => [p.thread_id, p])));
      }
      setLoadError(supportWarning);
    } catch (cause) {
      if (request === threadRequest.current) {
        setLoadError(
          cause instanceof Error ? cause.message : pick('Percakapan gagal dimuat.', 'Failed to load conversations.')
        );
      }
    } finally {
      if (request === threadRequest.current) setLoadingThreads(false);
    }
  }, [role, userId, pick]);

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
        void supabase.rpc('get_chat_thread_previews').then(({ data }) => {
          if (active && Array.isArray(data)) {
            setPreviews(Object.fromEntries((data as ThreadPreview[]).map((p) => [p.thread_id, p])));
          }
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${activeThreadId}` }, (payload) => {
        const updated = payload.new as Message;
        if (!active || currentThread.current !== updated.thread_id) return;
        setMessages((current) => current.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
        setPreviews((current) => {
          const existing = current[updated.thread_id];
          if (!existing || existing.created_at !== updated.created_at) return current;
          return {
            ...current,
            [updated.thread_id]: {
              ...existing,
              body: updated.body,
              image_url: updated.image_url ?? null,
            },
          };
        });
      })
      .subscribe(status => { if (active && status === 'SUBSCRIBED') void loadThreads(); });
    return () => {
      active = false;
      threadRequest.current++;
      setSearchVisible(false);
      setSearchQuery('');
      setSearchFocused(false);
      pullArmed.current = false;
      isDraggingInbox.current = false;
      pullProgress.set(0);
      void supabase.removeChannel(channel);
    };
  }, [loadThreads, userId, pullProgress]));

  const pullHintAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, pullProgress.get()));
    return {
      opacity: p,
      transform: [{ translateY: -6 + p * 10 }, { scale: 0.9 + p * 0.1 }],
    };
  });

  const animateInboxLayout = useCallback(() => {
    if (reducedMotion || Platform.OS === 'web') return;
    LayoutAnimation.configureNext({
      duration: 240,
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.spring,
        springDamping: 0.88,
      },
      delete: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
  }, [reducedMotion]);

  const openSearch = useCallback((focusInput = false) => {
    hapticSelection();
    pullArmed.current = false;
    pullProgress.set(0);
    animateInboxLayout();
    setSearchVisible(true);
    if (focusInput) {
      setTimeout(() => searchInputRef.current?.focus(), 140);
    }
  }, [pullProgress, animateInboxLayout]);

  const closeSearch = useCallback(() => {
    hapticSelection();
    searchInputRef.current?.blur();
    animateInboxLayout();
    setSearchQuery('');
    setSearchFocused(false);
    setSearchVisible(false);
  }, [animateInboxLayout]);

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
      }
      page.messages.forEach((m) => skipAnimIds.current.add(m.id));
      setMessages(current => mergeMessages(current, page.messages));
    } catch (cause) {
      if (!request.signal.aborted) {
        setMessageError({
          text: cause instanceof Error ? cause.message : pick('Pesan gagal dimuat.', 'Failed to load messages.'),
          before,
        });
      }
    } finally {
      if (!request.signal.aborted) setLoadingMessages(false);
    }
  }, [pick]);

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
        setMessages(current => mergeMessages(current, [incoming]));
        setPreviews((current) => ({
          ...current,
          [incoming.thread_id]: {
            thread_id: incoming.thread_id,
            sender_id: incoming.sender_id,
            body: incoming.body,
            image_url: incoming.image_url ?? null,
            created_at: incoming.created_at,
          },
        }));
        if (nearBottom.current) {
          requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${activeThreadId}` }, (payload) => {
        const updated = payload.new as Message;
        if (!active || currentThread.current !== updated.thread_id) return;
        setMessages((current) => current.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
        setPreviews((current) => {
          const existing = current[updated.thread_id];
          if (!existing || existing.created_at !== updated.created_at) return current;
          return {
            ...current,
            [updated.thread_id]: {
              ...existing,
              body: updated.body,
              image_url: updated.image_url ?? null,
            },
          };
        });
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

  const handlePickPhoto = async (source: 'library' | 'camera') => {
    if (sending) return;
    hapticSelection();
    setAttachOpen(false);
    setEmojiOpen(false);
    try {
      const picked = await pickImage(source, { allowsEditing: false });
      if (picked) setPendingPhoto(picked);
    } catch (error) {
      Alert.alert(
        pick('Foto gagal dipilih', 'Could not select photo'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    }
  };

  const handleOpenImage = useCallback((uri: string, caption?: string) => {
    setLightbox({ uri, caption });
  }, []);

  const handleDeleteMessage = useCallback(
    async (target: Message) => {
      if (!userId || target.sender_id !== userId || target.id.startsWith('pending:') || target.deleted_at) {
        return;
      }
      const deletedAt = new Date().toISOString();
      const snapshot = target;
      hapticImpact();
      setMessages((current) =>
        current.map((m) =>
          m.id === target.id
            ? { ...m, body: '', image_url: null, deleted_at: deletedAt }
            : m
        )
      );
      setPreviews((current) => {
        const existing = current[target.thread_id];
        if (!existing || existing.created_at !== target.created_at) return current;
        return {
          ...current,
          [target.thread_id]: { ...existing, body: '', image_url: null },
        };
      });
      const { error } = await supabase.rpc('delete_chat_message', {
        p_message_id: target.id,
      } as never);
      if (error) {
        setMessages((current) => current.map((m) => (m.id === snapshot.id ? snapshot : m)));
        Alert.alert(
          pick('Gagal menghapus pesan', 'Could not delete message'),
          error.message
        );
        return;
      }
      toast.show({
        title: pick('Pesan dihapus', 'Message deleted'),
        tone: 'info',
      });
    },
    [userId, pick, toast]
  );

  const handleMessageLongPress = useCallback(
    (message: Message, copyPayload: string) => {
      if (message.deleted_at) return;
      hapticImpact();
      const canDelete = message.sender_id === userId && !message.id.startsWith('pending:');
      if (!canDelete) {
        void handleCopyMessage(copyPayload);
        return;
      }
      Alert.alert(
        pick('Opsi pesan', 'Message options'),
        undefined,
        [
          {
            text: pick('Salin / Bagikan', 'Copy / Share'),
            onPress: () => void handleCopyMessage(copyPayload),
          },
          {
            text: pick('Hapus pesan', 'Delete message'),
            style: 'destructive',
            onPress: () => void handleDeleteMessage(message),
          },
          { text: pick('Batal', 'Cancel'), style: 'cancel' },
        ]
      );
    },
    [userId, pick, handleCopyMessage, handleDeleteMessage]
  );

  const send = async (overrideBody?: string) => {
    const body = (overrideBody ?? draft).trim();
    const photo = overrideBody !== undefined ? null : pendingPhoto;
    if ((!body && !photo) || !activeThreadId || !userId || sendLock.current) return;
    if (body.length > 2000) {
      Alert.alert(
        pick('Pesan terlalu panjang', 'Message too long'),
        pick('Maksimal 2000 karakter.', 'Maximum 2000 characters.')
      );
      return;
    }
    setSending(true);
    sendLock.current = true;
    hapticImpact();
    setEmojiOpen(false);
    setAttachOpen(false);
    const threadId = activeThreadId;
    pendingSeq.current += 1;
    const pendingId = `pending:${pendingSeq.current}`;
    const sentAt = new Date().toISOString().replace('Z', '+00:00');
    const optimisticBody = body || (photo ? '📷' : '');
    setMessages(current => [
      ...current,
      {
        id: pendingId,
        thread_id: threadId,
        sender_id: userId,
        body: optimisticBody,
        image_url: photo?.uri ?? null,
        created_at: sentAt,
      },
    ]);
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
    if (overrideBody === undefined) {
      editDraft('');
      setPendingPhoto(null);
      setSelection({ start: 0, end: 0 });
    }
    let uploaded: { path: string; url: string } | null = null;
    try {
      if (photo) {
        uploaded = await uploadImage(photo, `${userId}/chat`);
      }
      const { data, error } = uploaded
        ? await supabase.rpc('send_chat_photo_message', {
            p_thread_id: threadId,
            p_image_url: uploaded.url,
            p_body: body,
          })
        : await supabase.rpc('send_chat_message', { p_thread_id: threadId, p_body: body });
      if (error) throw error;
      if (!data) throw new Error(pick('Server belum mengonfirmasi pesan.', 'Server has not confirmed the message.'));
      skipAnimIds.current.add(data as string);
      stableKeys.current.set(data as string, pendingId);
      const confirmedUrl = uploaded?.url ?? null;
      if (currentThread.current === threadId) {
        setMessages(current => current.some(m => m.id === data)
          ? current.filter(m => m.id !== pendingId)
          : current.map(m =>
              m.id === pendingId
                ? { ...m, id: data as string, ...(confirmedUrl ? { image_url: confirmedUrl } : {}) }
                : m
            ));
      }
      setThreads(current => {
        const thread = current.find(t => t.id === threadId);
        if (!thread || thread.last_message_at >= sentAt) return current;
        return [{ ...thread, last_message_at: sentAt }, ...current.filter(t => t.id !== threadId)];
      });
      setPreviews((current) => ({
        ...current,
        [threadId]: {
          thread_id: threadId,
          sender_id: userId,
          body: optimisticBody,
          image_url: confirmedUrl,
          created_at: sentAt,
        },
      }));
    } catch (error) {
      if (uploaded?.path) {
        await supabase.storage.from(IMAGE_BUCKET).remove([uploaded.path]).catch(() => {});
      }
      if (draft) drafts.current.set(threadId, draft);
      if (currentThread.current === threadId) {
        setMessages(current => current.filter(m => m.id !== pendingId));
        setDraft(draft);
        setSelection({ start: draft.length, end: draft.length });
        if (photo) setPendingPhoto(photo);
      }
      Alert.alert(
        pick('Pesan gagal dikirim', 'Failed to send message'),
        error instanceof Error ? error.message : pick('Coba lagi.', 'Please try again.')
      );
    } finally {
      setSending(false);
      sendLock.current = false;
    }
  };

  useEffect(() => {
    setTabBarHidden(Boolean(activeThreadId && !closingRoom && focused));
    return () => setTabBarHidden(false);
  }, [activeThreadId, closingRoom, focused]);

  if (loadingThreads && !threads.length) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <ChatInboxSkeleton />
      </SafeAreaView>
    );
  }

  const activeLastOtherSenderId =
    activeThread && activeThread.kind !== 'donation' && role !== 'admin'
      ? [...messages].reverse().find((m) => m.sender_id !== userId)?.sender_id
      : undefined;
  const activeOther = activeThread
    ? resolveOtherProfile(activeThread, userId ?? '', role, profiles, activeLastOtherSenderId)
    : undefined;
  const activeTitle = activeThread
    ? profileDisplayName(activeOther, threadFallbackName(activeThread, role, lang))
    : '';
  const activeMeta = activeThread ? threadContextLabel(activeThread, role, lang) : '';
  const quickReplies =
    !activeThread || activeThread.kind !== 'donation' || role === 'admin'
      ? []
      : role === 'partner'
        ? lang === 'en'
          ? [
              'On my way to pick up 🚚',
              'Arrived at the location 📍',
              'Could you share the 4-digit code?',
              'Thank you so much! 🙏',
            ]
          : [
              'Otw jemput ya 🚚',
              'Sudah sampai lokasi 📍',
              'Boleh minta kode 4 digitnya?',
              'Terima kasih banyak! 🙏',
            ]
        : lang === 'en'
          ? [
              'Food is ready for pickup 🍱',
              'Please head straight to the location 📍',
              'Handed over ✅',
              'Thank you for helping! 🙏',
            ]
          : [
              'Makanan sudah siap diambil 🍱',
              'Silakan langsung ke lokasi 📍',
              'Sudah saya serahkan ya ✅',
              'Terima kasih sudah membantu! 🙏',
            ];
  const showQuickReplies =
    quickReplies.length > 0 &&
    !draft.trim() &&
    !pendingPhoto &&
    !attachOpen &&
    !emojiOpen &&
    !sending;

  const roomView = activeThread ? (
      <Animated.View
        pointerEvents={closingRoom ? 'none' : 'auto'}
        style={[
          styles.roomOverlay,
          { backgroundColor: theme.background },
          roomLayerStyle,
        ]}
      >
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.safe, { backgroundColor: theme.background }]}
      >
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View
            style={[
              styles.chatHeader,
              { borderBottomColor: theme.border, backgroundColor: theme.card },
            ]}
          >
            <SpringPressable
              onPress={closeRoom}
              scaleTo={0.9}
              accessibilityRole="button"
              accessibilityLabel={pick('Kembali ke daftar pesan', 'Back to messages list')}
              style={[styles.back, { backgroundColor: theme.muted }]}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </SpringPressable>
            <ChatAvatar
              uri={activeOther?.avatar_url}
              label={activeTitle}
              size={40}
              hasProfile={!!activeOther}
              fallbackIcon={activeThread.kind === 'donation' ? 'basket-outline' : 'shield-checkmark-outline'}
            />
            <View style={styles.chatHeaderText}>
              <Text numberOfLines={1} style={[styles.chatTitle, { color: theme.text }]}>{activeTitle}</Text>
              <View style={styles.chatHeaderMetaRow}>
                <View
                  style={[
                    styles.chatHeaderBadge,
                    {
                      backgroundColor:
                        activeThread.kind === 'donation' ? theme.secondary : theme.freshSoft,
                    },
                  ]}
                >
                  {activeThread.kind === 'donation' ? (
                    <BrandMark size={11} color={theme.primary} heartColor={theme.secondary} />
                  ) : (
                    <Ionicons name="shield-checkmark" size={10} color={theme.freshInk} />
                  )}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.chatHeaderBadgeText,
                      {
                        color:
                          activeThread.kind === 'donation' ? theme.primary : theme.freshInk,
                      },
                    ]}
                  >
                    {activeMeta}
                  </Text>
                </View>
              </View>
            </View>
          </View>
          {loadError ? <Text accessibilityRole="alert" style={[styles.empty, { color: theme.urgentInk }]}>{loadError}</Text> : null}
          {messageError ? (
            <SpringPressable accessibilityRole="button" scaleTo={0.97} onPress={() => void loadMessages(activeThread.id, messageError.before)}>
              <Text style={[styles.empty, { color: theme.urgentInk }]}>
                {messageError.text} · {pick('Coba lagi', 'Try again')}
              </Text>
            </SpringPressable>
          ) : null}
          {typing ? <TypingIndicator /> : null}

          <View style={styles.messagesStage}>
            <ChatWallpaper />
            {loadingMessages && !messages.length ? (
              <ChatMessagesSkeleton />
            ) : !messages.length ? (
              <View style={styles.center}>
                {messageError ? null : (
                  <Text style={[styles.empty, { color: theme.textSecondary }]}>
                    {pick('Belum ada pesan. Mulai percakapan.', 'No messages yet. Start the conversation.')}
                  </Text>
                )}
              </View>
            ) : (
              <FlatList
                key={activeThread.id}
                ref={listRef}
                data={invertedMessages}
                inverted
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                onScroll={({ nativeEvent: e }) => {
                  const offsetY = e.contentOffset.y;
                  nearBottom.current = offsetY < 80;
                  const shouldShow = offsetY > 220;
                  setShowScrollToLatest((prev) => (prev === shouldShow ? prev : shouldShow));
                }}
                scrollEventThrottle={64}
                keyExtractor={(item) => stableKeys.current.get(item.id) ?? item.id}
                contentContainerStyle={[styles.messages, styles.messagesInverted]}
                maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                ListFooterComponent={olderBefore ? (
                  <SpringPressable
                    accessibilityRole="button"
                    disabled={loadingMessages}
                    scaleTo={0.96}
                    onPress={() => void loadMessages(activeThread.id, olderBefore)}
                    style={{ padding: 14, alignItems: 'center' }}
                  >
                    <Text style={{ color: theme.primary, fontFamily: jakartaFont('semibold') }}>
                      {loadingMessages ? pick('Memuat…', 'Loading…') : pick('Muat pesan sebelumnya', 'Load earlier messages')}
                    </Text>
                  </SpringPressable>
                ) : undefined}
                renderItem={({ item, index }) => {
                  const mine = item.sender_id === userId;
                  const senderProfile = profiles[item.sender_id];
                  const fallbackSender = threadFallbackName(activeThread, role, lang);
                  const sender = mine ? pick('Anda', 'You') : profileDisplayName(senderProfile, fallbackSender);
                  const olderMsg = index < invertedMessages.length - 1 ? invertedMessages[index + 1] : null;
                  const showDate = !olderMsg || dayKey(olderMsg.created_at) !== dayKey(item.created_at);
                  const isDivider = item.id === dividerId;
                  const showSenderMeta = !mine && (showDate || isDivider || !olderMsg || olderMsg.sender_id !== item.sender_id);
                  return (
                    <MessageBubble
                      message={item}
                      mine={mine}
                      sender={sender}
                      senderAvatarUrl={senderProfile?.avatar_url ?? null}
                      showSenderMeta={showSenderMeta}
                      divider={isDivider}
                      dateLabel={
                        showDate
                          ? formatDaySeparator(item.created_at, lang, formatters.daySameYear, formatters.dayFull)
                          : undefined
                      }
                      timeLabel={formatters.clock.format(new Date(item.created_at))}
                      animate={!skipAnimIds.current.has(item.id)}
                      onLongPress={(payload) => handleMessageLongPress(item, payload)}
                      onOpenImage={handleOpenImage}
                    />
                  );
                }}
              />
            )}
            {showScrollToLatest ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(160)}
                exiting={reducedMotion ? undefined : FadeOutDown.duration(130)}
                style={styles.scrollLatestWrap}
              >
                <SpringPressable
                  onPress={() => {
                    listRef.current?.scrollToOffset({ offset: 0, animated: true });
                    setShowScrollToLatest(false);
                  }}
                  scaleTo={0.88}
                  accessibilityRole="button"
                  accessibilityLabel={pick('Ke pesan terbaru', 'Jump to latest messages')}
                  style={[
                    styles.scrollLatestBtn,
                    { backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="chevron-down" size={20} color={theme.primary} />
                </SpringPressable>
              </Animated.View>
            ) : null}
          </View>

          {pendingPhoto ? (
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.duration(180)}
              exiting={reducedMotion ? undefined : FadeOutDown.duration(130)}
              style={[styles.photoPreviewBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}
            >
              <View style={styles.photoPreviewInner}>
                <Image
                  source={pendingPhoto.uri}
                  contentFit="cover"
                  style={[styles.photoPreviewThumb, { borderColor: theme.border }]}
                  accessibilityLabel={pick('Pratinjau foto yang akan dikirim', 'Preview of photo to send')}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.photoPreviewTitle, { color: theme.text }]}>
                    {pick('Foto siap dikirim', 'Photo ready to send')}
                  </Text>
                  <Text numberOfLines={1} style={[styles.photoPreviewSub, { color: theme.textSecondary }]}>
                    {pick('Tambah keterangan atau tekan kirim', 'Add a caption or tap send')}
                  </Text>
                </View>
                <SpringPressable
                  onPress={() => setPendingPhoto(null)}
                  disabled={sending}
                  scaleTo={0.86}
                  accessibilityRole="button"
                  accessibilityLabel={pick('Batalkan foto', 'Remove photo')}
                  hitSlop={8}
                  style={styles.photoRemoveBtn}
                >
                  <Ionicons name="close-circle" size={24} color={theme.textSecondary} />
                </SpringPressable>
              </View>
            </Animated.View>
          ) : null}

          {attachOpen ? (
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.duration(180)}
              exiting={reducedMotion ? undefined : FadeOutDown.duration(130)}
              style={[styles.attachTray, { backgroundColor: theme.card, borderTopColor: theme.border }]}
            >
              <View style={styles.attachTrayInner}>
                <SpringPressable
                  onPress={() => void handlePickPhoto('library')}
                  disabled={sending}
                  scaleTo={0.95}
                  accessibilityRole="button"
                  style={[styles.attachOption, { backgroundColor: theme.secondary }]}
                >
                  <Ionicons name="images-outline" size={19} color={theme.primary} />
                  <Text style={[styles.attachOptionText, { color: theme.primary }]}>
                    {pick('Pilih dari Galeri', 'Choose from Gallery')}
                  </Text>
                </SpringPressable>
                {Platform.OS !== 'web' ? (
                  <SpringPressable
                    onPress={() => void handlePickPhoto('camera')}
                    disabled={sending}
                    scaleTo={0.95}
                    accessibilityRole="button"
                    style={[styles.attachOption, { backgroundColor: theme.freshSoft }]}
                  >
                    <Ionicons name="camera-outline" size={19} color={theme.freshInk} />
                    <Text style={[styles.attachOptionText, { color: theme.freshInk }]}>
                      {pick('Ambil Foto', 'Take Photo')}
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>
            </Animated.View>
          ) : null}

          {emojiOpen ? (
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.duration(180)}
              exiting={reducedMotion ? undefined : FadeOutDown.duration(130)}
              style={[styles.emojiTray, { backgroundColor: theme.card, borderTopColor: theme.border }]}
            >
              {['😊', '😀', '😂', '❤️', '👍', '🙏', '🎉', '🤝', '🍱', '🍞', '🚚', '📍', '✅', '👋', '🥰', '😅'].map(emoji => (
                <SpringPressable key={emoji} disabled={sending} scaleTo={1.24} accessibilityRole="button" accessibilityLabel={pick(`Tambahkan ${emoji}`, `Insert ${emoji}`)} style={styles.emojiButton} onPress={() => {
                  const { start, end } = selection;
                  const next = draft.slice(0, start) + emoji + draft.slice(end);
                  if (next.length > 2000) return;
                  editDraft(next);
                  const cursor = start + emoji.length;
                  setSelection({ start: cursor, end: cursor });
                  inputRef.current?.focus();
                }}><Text style={styles.emoji}>{emoji}</Text></SpringPressable>
              ))}
            </Animated.View>
          ) : null}
          <View
            style={[
              styles.composerDock,
              {
                backgroundColor: theme.card,
                borderTopColor: theme.border,
              },
            ]}
          >
            {quickReplies.length > 0 ? (
              <QuickReplyBar
                replies={quickReplies}
                visible={showQuickReplies}
                onSelect={(reply) => void send(reply)}
              />
            ) : null}
            <View style={styles.composerOuter}>
              <View
                style={[
                  styles.composerPill,
                  {
                    backgroundColor: theme.muted,
                    borderColor: composerFocused ? theme.primary : theme.input,
                  },
                ]}
              >
                <SpringPressable
                  accessibilityRole="button"
                  accessibilityLabel={pick('Kirim foto', 'Attach photo')}
                  accessibilityState={{ expanded: attachOpen, disabled: sending }}
                  disabled={sending}
                  scaleTo={0.86}
                  onPress={() => {
                    setEmojiOpen(false);
                    setAttachOpen(open => !open);
                  }}
                  style={[
                    styles.composerIconBtn,
                    (attachOpen || pendingPhoto) && { backgroundColor: theme.secondary },
                  ]}
                >
                  <Ionicons
                    name={attachOpen ? 'close-circle-outline' : 'image-outline'}
                    size={21}
                    color={attachOpen || pendingPhoto ? theme.primary : theme.textSecondary}
                  />
                </SpringPressable>
                <SpringPressable
                  accessibilityRole="button"
                  accessibilityLabel={pick('Pilih emoji', 'Choose emoji')}
                  accessibilityState={{ expanded: emojiOpen, disabled: sending }}
                  disabled={sending}
                  scaleTo={0.86}
                  onPress={() => {
                    setAttachOpen(false);
                    setEmojiOpen(open => !open);
                  }}
                  style={[
                    styles.composerIconBtn,
                    emojiOpen && { backgroundColor: theme.secondary },
                  ]}
                >
                  <Ionicons
                    name="happy-outline"
                    size={21}
                    color={emojiOpen ? theme.primary : theme.textSecondary}
                  />
                </SpringPressable>
                <TextInput
                  ref={inputRef}
                  value={draft}
                  onChangeText={editDraft}
                  selection={selection}
                  onSelectionChange={event => setSelection(event.nativeEvent.selection)}
                  onFocus={() => setComposerFocused(true)}
                  onBlur={() => {
                    setComposerFocused(false);
                    stopTyping();
                  }}
                  maxLength={2000}
                  placeholder={
                    pendingPhoto
                      ? pick('Tambah keterangan foto (opsional)...', 'Add a caption (optional)...')
                      : pick('Tulis pesan...', 'Write a message...')
                  }
                  placeholderTextColor={theme.textSecondary}
                  accessibilityLabel={pick('Tulis pesan', 'Write a message')}
                  multiline
                  returnKeyType="send"
                  submitBehavior="submit"
                  onSubmitEditing={() => {
                    if (!sending && (draft.trim() !== '' || pendingPhoto !== null)) void send();
                  }}
                  onKeyPress={(event) => {
                    if (Platform.OS !== 'web') return;
                    const nativeEvent = event.nativeEvent as { key?: string; shiftKey?: boolean };
                    if (nativeEvent.key === 'Enter' && !nativeEvent.shiftKey) {
                      event.preventDefault();
                      if (!sending && (draft.trim() !== '' || pendingPhoto !== null)) void send();
                    }
                  }}
                  style={[styles.input, { color: theme.text }]}
                />
              </View>
              <AnimatedSendButton
                onPress={() => void send()}
                sending={sending}
                disabled={sending || (draft.trim() === '' && !pendingPhoto)}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
        <PhotoLightbox
          visible={!!lightbox}
          uri={lightbox?.uri}
          caption={lightbox?.caption}
          onClose={() => setLightbox(null)}
        />
      </SafeAreaView>
      </Animated.View>
  ) : null;

  return (
    <View style={[styles.safe, { backgroundColor: theme.background, overflow: 'hidden' }]}>
      <Animated.View
        pointerEvents={activeThread && !closingRoom ? 'none' : 'auto'}
        style={[StyleSheet.absoluteFill, inboxLayerStyle]}
      >
        <SafeAreaView
          edges={tabBarHeight > 0 ? ['top', 'left', 'right'] : undefined}
          style={[styles.safe, { backgroundColor: theme.background }]}
        >
      <AppBackground />
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {pick('Pesan', 'Messages')}
          </Text>
          <View style={styles.headerActions}>
            {threads.length > 0 ? (
              <HeaderSearchToggle
                active={searchVisible}
                onPress={() => (searchVisible ? closeSearch() : openSearch(true))}
              />
            ) : null}
            <NotificationBell />
          </View>
        </View>
        {loadError ? (
          <SpringPressable accessibilityRole="button" scaleTo={0.97} onPress={loadThreads}>
            <Text style={{ color: theme.urgentInk }}>
              {loadError} · {pick('Coba lagi', 'Try again')}
            </Text>
          </SpringPressable>
        ) : null}

        {/* Native-smooth Pull-to-Reveal Search Bar */}
        {searchVisible ? (
          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: theme.card,
                  borderColor: searchFocused ? theme.primary : theme.border,
                },
              ]}
            >
              <Ionicons
                name="search-outline"
                size={18}
                color={searchFocused ? theme.primary : theme.textSecondary}
              />
              <TextInput
                ref={searchInputRef}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder={pick('Cari username atau donasi...', 'Search username or donation...')}
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel={pick('Cari percakapan', 'Search conversations')}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
                style={[styles.searchInput, { color: theme.text }]}
              />
              {searchQuery.length > 0 ? (
                <SpringPressable
                  onPress={() => setSearchQuery('')}
                  scaleTo={0.84}
                  accessibilityRole="button"
                  accessibilityLabel={pick('Hapus pencarian', 'Clear search')}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
                </SpringPressable>
              ) : null}
            </View>
            <SpringPressable
              onPress={closeSearch}
              scaleTo={0.92}
              accessibilityRole="button"
              style={styles.cancelSearchBtn}
            >
              <Text style={[styles.cancelSearchText, { color: theme.primary }]}>
                {pick('Batal', 'Cancel')}
              </Text>
            </SpringPressable>
          </View>
        ) : null}
      </View>
      <View style={styles.inboxListStage}>
        {/* Floating pull hint (100% GPU transform/opacity, zero React re-renders during scroll) */}
        {!searchVisible && threads.length > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.pullHintFloating, pullHintAnimatedStyle]}>
            <View style={[styles.pullHintPill, { backgroundColor: theme.secondary }]}>
              <Ionicons name="search" size={13} color={theme.primary} />
              <Text style={[styles.pullHintText, { color: theme.primary }]}>
                {pick('Tarik untuk mencari', 'Pull to search')}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <FlatList
          data={filteredThreads}
          keyExtractor={(item) => item.id}
          alwaysBounceVertical
          keyboardDismissMode="on-drag"
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            isDraggingInbox.current = true;
          }}
          onScroll={({ nativeEvent: e }) => {
            const y = e.contentOffset.y;
            if (!searchVisible && threads.length > 0 && isDraggingInbox.current) {
              if (y < -4) {
                pullProgress.set(Math.min(1, Math.abs(y) / 48));
                if (y <= -48 && !pullArmed.current) {
                  pullArmed.current = true;
                  hapticSelection();
                } else if (y > -40 && pullArmed.current) {
                  pullArmed.current = false;
                }
              } else {
                if (pullProgress.get() > 0) pullProgress.set(0);
                pullArmed.current = false;
              }
            } else if (
              searchVisible &&
              isDraggingInbox.current &&
              !searchFocused &&
              searchQuery.trim() === '' &&
              y > 44
            ) {
              animateInboxLayout();
              setSearchVisible(false);
            }
          }}
          onScrollEndDrag={() => {
            isDraggingInbox.current = false;
            if (pullArmed.current && !searchVisible) {
              openSearch(false);
              return;
            }
            if (pullProgress.get() > 0) {
              pullProgress.set(reducedMotion ? 0 : withTiming(0, { duration: 160 }));
            }
          }}
          contentContainerStyle={[styles.list, tabBarHeight > 0 ? { paddingBottom: 24 + tabBarHeight } : null]}
          ListEmptyComponent={
            <Card>
              <View style={styles.emptyBox}>
                <View style={[styles.emptyIconWrap, { backgroundColor: theme.secondary }]}>
                  <Ionicons name={searchQuery.trim() ? 'search-outline' : 'chatbubbles-outline'} size={26} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {searchQuery.trim()
                    ? pick('Percakapan tidak ditemukan', 'No conversations found')
                    : pick('Belum ada percakapan', 'No conversations yet')}
                </Text>
                <Text style={[styles.empty, { color: theme.textSecondary }]}>
                  {searchQuery.trim()
                    ? pick(
                        `Tidak ada chat yang cocok dengan "${searchQuery.trim()}".`,
                        `No chats match "${searchQuery.trim()}".`
                      )
                    : role === 'admin'
                      ? pick(
                          'Percakapan bantuan dari provider dan mitra akan muncul di sini.',
                          'Support conversations from providers and partners will appear here.'
                        )
                      : pick(
                          'Buka detail donasi untuk menghubungi penyedia, atau mulai chat bantuan dengan Admin.',
                          'Open a donation to message the provider, or start a support chat with Admin.'
                        )}
                </Text>
                {searchQuery.trim() ? (
                  <SpringPressable
                    onPress={() => setSearchQuery('')}
                    scaleTo={0.94}
                    accessibilityRole="button"
                    style={[styles.resetSearchBtn, { backgroundColor: theme.secondary }]}
                  >
                    <Text style={[styles.resetSearchText, { color: theme.primary }]}>
                      {pick('Tampilkan semua', 'Show all')}
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>
            </Card>
          }
          renderItem={({ item }) => {
            const other = resolveOtherProfile(item, userId ?? '', role, profiles);
            const unreadCount = unreadByThread.get(item.id)?.length ?? 0;
            const title = profileDisplayName(other, threadFallbackName(item, role, lang));
            const subtitle = threadContextLabel(item, role, lang);
            const preview = previews[item.id];
            const previewText = formatThreadPreview(preview, userId ?? '', lang);
            return (
              <ThreadRow
                title={title}
                subtitle={subtitle}
                previewText={previewText}
                hasPreview={!!preview}
                timeLabel={formatters.time.format(new Date(preview?.created_at ?? item.last_message_at))}
                avatarUrl={other?.avatar_url}
                hasProfile={!!other}
                isDonation={item.kind === 'donation'}
                fallbackIcon={item.kind === 'donation' ? 'basket-outline' : 'chatbubble-ellipses-outline'}
                unreadCount={unreadCount}
                onPress={() => {
                  hapticSelection();
                  selectThread(item.id);
                }}
              />
            );
          }}
        />
      </View>
        </SafeAreaView>
      </Animated.View>
      {roomView}
    </View>
  );
}

const QuickReplyBar = memo(function QuickReplyBar({
  replies,
  visible,
  onSelect,
}: {
  replies: string[];
  visible: boolean;
  onSelect: (reply: string) => void;
}) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    const target = visible ? 1 : 0;
    progress.set(
      reducedMotion
        ? target
        : withTiming(target, {
            duration: 210,
            easing: Easing.out(Easing.cubic),
          })
    );
  }, [visible, reducedMotion, progress]);

  const barStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      height: p * 44,
      opacity: p,
      transform: [{ translateY: (1 - p) * 6 }],
    };
  });

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.quickReplyStripWrap, barStyle]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.quickReplyStrip}
      >
        {replies.map((reply) => (
          <SpringPressable
            key={reply}
            scaleTo={0.94}
            accessibilityRole="button"
            accessibilityLabel={pick(`Kirim cepat: ${reply}`, `Quick send: ${reply}`)}
            onPress={() => onSelect(reply)}
            style={[
              styles.quickReplyChip,
              {
                backgroundColor: theme.muted,
                borderColor: theme.border,
              },
            ]}
          >
            <Ionicons name="flash" size={12} color={theme.primary} />
            <Text style={[styles.quickReplyText, { color: theme.text }]}>{reply}</Text>
          </SpringPressable>
        ))}
      </ScrollView>
    </Animated.View>
  );
});

function HeaderSearchToggle({ active, onPress }: { active: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        scale.set(reducedMotion ? 0.94 : withSpring(0.88, { damping: 14, stiffness: 360 }));
      }}
      onPressOut={() => {
        scale.set(reducedMotion ? 1 : withSpring(1, { damping: 14, stiffness: 320 }));
      }}
      accessibilityRole="button"
      accessibilityLabel={active ? pick('Tutup pencarian', 'Close search') : pick('Cari percakapan', 'Search conversations')}
    >
      <Animated.View
        style={[
          styles.headerIconBtn,
          {
            backgroundColor: active ? theme.primary : theme.card,
            borderColor: active ? theme.primary : theme.border,
          },
          animatedStyle,
        ]}
      >
        <Ionicons
          name={active ? 'close' : 'search-outline'}
          size={19}
          color={active ? theme.primaryForeground : theme.text}
        />
      </Animated.View>
    </Pressable>
  );
}

const ThreadRow = memo(function ThreadRow({
  title,
  subtitle,
  previewText,
  hasPreview,
  timeLabel,
  avatarUrl,
  hasProfile,
  isDonation,
  fallbackIcon,
  unreadCount,
  onPress,
}: {
  title: string;
  subtitle: string;
  previewText: string;
  hasPreview: boolean;
  timeLabel: string;
  avatarUrl?: string | null;
  hasProfile: boolean;
  isDonation: boolean;
  fallbackIcon: keyof typeof Ionicons.glyphMap;
  unreadCount: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const chevronX = useSharedValue(0);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: chevronX.get() }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (reducedMotion) return;
        scale.set(withSpring(0.975, { damping: 16, stiffness: 360 }));
        chevronX.set(withSpring(3, { damping: 16, stiffness: 360 }));
      }}
      onPressOut={() => {
        if (reducedMotion) return;
        scale.set(withSpring(1, { damping: 14, stiffness: 280 }));
        chevronX.set(withSpring(0, { damping: 14, stiffness: 280 }));
      }}
      accessibilityRole="button"
    >
      <Animated.View
        style={[
          styles.thread,
          isDark ? styles.threadShadowDark : styles.threadShadowLight,
          {
            backgroundColor: theme.card,
            borderColor: unreadCount > 0 ? theme.primary : theme.border,
          },
          cardStyle,
        ]}
      >
        {unreadCount > 0 ? (
          <View style={[styles.threadAccentBar, { backgroundColor: theme.primary }]} />
        ) : null}
        <View style={styles.avatarWrap}>
          <View
            style={[
              styles.avatarHalo,
              unreadCount > 0 ? { borderColor: theme.primary, borderWidth: 2, padding: 2 } : null,
            ]}
          >
            <ChatAvatar
              uri={avatarUrl}
              label={title}
              size={unreadCount > 0 ? 44 : 48}
              hasProfile={hasProfile}
              fallbackIcon={fallbackIcon}
            />
          </View>
          <View
            style={[
              styles.avatarTypeCorner,
              {
                backgroundColor: isDonation ? theme.secondary : theme.freshSoft,
                borderColor: theme.card,
              },
            ]}
          >
            {isDonation ? (
              <BrandMark size={10} color={theme.primary} heartColor={theme.secondary} />
            ) : (
              <Ionicons name="shield-checkmark" size={9.5} color={theme.freshInk} />
            )}
          </View>
        </View>
        <View style={styles.threadBody}>
          <View style={styles.threadTopRow}>
            <Text numberOfLines={1} style={[styles.threadTitle, { color: theme.text }]}>{title}</Text>
            <Text style={[styles.threadTime, { color: unreadCount > 0 ? theme.primary : theme.textSecondary }]}>
              {timeLabel}
            </Text>
          </View>
          <View style={styles.threadPreviewRow}>
            <Text
              numberOfLines={1}
              style={[
                styles.threadPreviewText,
                {
                  color: unreadCount > 0 ? theme.text : theme.textSecondary,
                  fontFamily: unreadCount > 0 ? jakartaFont('semibold') : fontFamily,
                  opacity: hasPreview ? 1 : 0.72,
                },
              ]}
            >
              {previewText}
            </Text>
            <View style={styles.threadRightMeta}>
              {unreadCount > 0 ? (
                <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
                  <Text style={[styles.unreadBadgeText, { color: theme.primaryForeground }]}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              ) : (
                <Animated.View style={chevronStyle}>
                  <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
                </Animated.View>
              )}
            </View>
          </View>
          <View style={styles.threadBottomRow}>
            <View
              style={[
                styles.kindPill,
                {
                  backgroundColor: isDonation ? theme.secondary : theme.freshSoft,
                },
              ]}
            >
              {isDonation ? (
                <BrandMark size={11} color={theme.primary} heartColor={theme.secondary} />
              ) : (
                <Ionicons name="shield-checkmark" size={10.5} color={theme.freshInk} />
              )}
              <Text
                numberOfLines={1}
                style={[
                  styles.kindPillText,
                  { color: isDonation ? theme.secondaryForeground : theme.freshInk },
                ]}
              >
                {subtitle}
              </Text>
            </View>
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
});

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
  const { pick } = useLanguage();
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
      <Text style={[styles.typingText, { color: theme.secondaryForeground }]}>
        {pick('Sedang mengetik', 'Typing')}
      </Text>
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
  const { pick } = useLanguage();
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
      accessibilityLabel={pick('Kirim pesan', 'Send message')}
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

function ChatAvatar({
  uri,
  label,
  size,
  hasProfile,
  fallbackIcon = 'person-outline',
}: {
  uri?: string | null;
  label: string;
  size: number;
  hasProfile: boolean;
  fallbackIcon?: keyof typeof Ionicons.glyphMap;
}) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const radius = size / 2;
  const fontSize = Math.max(11, Math.round(size * 0.4));

  return (
    <View
      style={[
        styles.avatarFrame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: theme.secondary,
        },
      ]}
    >
      {uri ? (
        <Image
          source={uri}
          contentFit="cover"
          cachePolicy="memory-disk"
          style={{ width: size, height: size, borderRadius: radius }}
          accessibilityLabel={pick(`Foto profil ${label}`, `Profile photo of ${label}`)}
        />
      ) : hasProfile ? (
        <Text style={[styles.avatarInitial, { color: theme.primary, fontSize }]}>
          {profileInitial(label)}
        </Text>
      ) : fallbackIcon === 'basket-outline' ? (
        <BrandMark size={Math.round(size * 0.48)} color={theme.primary} heartColor={theme.secondary} />
      ) : (
        <Ionicons name={fallbackIcon} size={Math.round(size * 0.45)} color={theme.primary} />
      )}
    </View>
  );
}

const MessageBubble = memo(function MessageBubble({
  message,
  mine,
  sender,
  senderAvatarUrl,
  showSenderMeta,
  divider,
  dateLabel,
  timeLabel,
  animate,
  onLongPress,
  onOpenImage,
}: {
  message: Message;
  mine: boolean;
  sender: string;
  senderAvatarUrl: string | null;
  showSenderMeta: boolean;
  divider: boolean;
  dateLabel?: string;
  timeLabel: string;
  animate: boolean;
  onLongPress: (body: string) => void;
  onOpenImage: (uri: string, caption?: string) => void;
}) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const isPending = message.id.startsWith('pending:');
  const isDeleted = Boolean(message.deleted_at) || (!message.image_url && !message.body.trim() && !isPending);
  const hasImage = !isDeleted && !!message.image_url;
  const captionText = isDeleted ? '' : hasImage && message.body.trim() === '📷' ? '' : message.body;
  const isPhotoOnly = hasImage && !captionText;
  const shouldAnimate = animate && !reducedMotion;

  const isShortSingleLine =
    !hasImage && !captionText.includes('\n') && captionText.length <= 22;

  const enterProgress = useSharedValue(shouldAnimate ? 0 : 1);

  useEffect(() => {
    if (!shouldAnimate) {
      enterProgress.set(1);
      return;
    }
    enterProgress.set(
      withSpring(1, {
        damping: 20,
        stiffness: 290,
        mass: 0.82,
      })
    );
  }, [shouldAnimate, enterProgress]);

  const bubbleAnimatedStyle = useAnimatedStyle(() => {
    const p = enterProgress.get();
    const inv = 1 - p;
    return {
      opacity: Math.min(1, p * 1.45),
      transform: [
        { translateY: inv * (mine ? 18 : 12) },
        { translateX: inv * (mine ? 14 : -10) },
        { scale: 0.91 + p * 0.09 },
      ],
    };
  });

  const copyPayload = captionText || message.image_url || message.body;

  const bubbleContent = (
    <Pressable
      onPress={
        hasImage && !isPending
          ? () => onOpenImage(message.image_url!, captionText || sender)
          : undefined
      }
      onLongPress={isDeleted ? undefined : () => onLongPress(copyPayload)}
      delayLongPress={320}
      accessibilityHint={
        isDeleted
          ? undefined
          : hasImage
            ? pick('Ketuk untuk memperbesar foto, tekan lama untuk membagikan', 'Tap to zoom photo, long press to share')
            : pick('Tekan lama untuk menyalin atau menghapus pesan', 'Long press to copy or delete message')
      }
      style={({ pressed }) => [mine ? styles.bubbleMinePress : styles.bubbleOtherPress, pressed && !isDeleted ? { opacity: 0.9 } : null]}
    >
      <Animated.View
        style={[
          styles.bubble,
          hasImage ? styles.bubbleWithImage : null,
          isPhotoOnly ? styles.bubblePhotoOnly : null,
          mine ? styles.bubbleMine : styles.bubbleOther,
          isDeleted
            ? {
                backgroundColor: theme.muted,
                borderColor: theme.border,
                borderWidth: StyleSheet.hairlineWidth,
              }
            : isPhotoOnly
              ? { backgroundColor: 'transparent', borderWidth: 0 }
              : {
                  backgroundColor: mine ? theme.primary : theme.card,
                  borderColor: theme.border,
                  borderWidth: mine ? 0 : StyleSheet.hairlineWidth,
                },
          bubbleAnimatedStyle,
        ]}
      >
        {!mine && showSenderMeta ? (
          <Text
            numberOfLines={1}
            style={[
              styles.sender,
              hasImage && !isPhotoOnly ? styles.senderWithImage : null,
              isPhotoOnly ? styles.senderPhotoOnly : null,
              { color: theme.primary },
            ]}
          >
            {sender}
          </Text>
        ) : null}

        {isDeleted ? (
          <View style={styles.deletedBubbleRow}>
            <Ionicons name="ban-outline" size={14} color={theme.textSecondary} />
            <Text style={[styles.deletedBubbleText, { color: theme.textSecondary }]}>
              {pick('Pesan ini telah dihapus', 'This message was deleted')}
            </Text>
            <Text style={[styles.bubbleTime, { color: theme.textSecondary, opacity: 0.72 }]}>
              {timeLabel}
            </Text>
          </View>
        ) : null}

        {hasImage ? (
          <View style={[styles.bubbleImageWrap, isPhotoOnly ? styles.bubbleImageFull : null]}>
            <Image
              source={message.image_url!}
              contentFit="cover"
              cachePolicy="memory-disk"
              style={styles.bubbleImage}
              accessibilityLabel={captionText || pick('Foto pesan', 'Chat photo')}
            />
            {isPending ? (
              <View style={styles.bubbleImageOverlay}>
                <ActivityIndicator color="#FFFFFF" size="small" />
              </View>
            ) : null}
            {!captionText ? (
              <View style={styles.bubbleImageTimePill}>
                <Text style={styles.bubbleImageTimeText}>
                  {isPending ? '…' : timeLabel}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {captionText ? (
          <View
            style={[
              isShortSingleLine ? styles.bubbleContentInline : styles.bubbleContentStack,
              hasImage ? styles.bubbleCaptionRow : null,
            ]}
          >
            <Text selectable style={[styles.bubbleBody, { color: mine ? theme.primaryForeground : theme.text }]}>
              {captionText}
            </Text>
            <View style={[styles.bubbleMetaInline, !isShortSingleLine && styles.bubbleMetaStacked]}>
              <Text
                style={[
                  styles.bubbleTime,
                  { color: mine ? theme.primaryForeground : theme.textSecondary, opacity: mine ? 0.8 : 0.78 },
                ]}
              >
                {isPending ? '…' : timeLabel}
              </Text>
              {mine ? (
                <Ionicons
                  name={isPending ? 'time-outline' : 'checkmark-done'}
                  size={13}
                  color={theme.primaryForeground}
                  style={{ opacity: isPending ? 0.65 : 0.85 }}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );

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
          {pick('Pesan baru', 'New messages')}
        </Text>
      ) : null}
      {mine ? (
        bubbleContent
      ) : (
        <View style={styles.otherMessageRow}>
          {showSenderMeta ? (
            <ChatAvatar uri={senderAvatarUrl} label={sender} size={28} hasProfile />
          ) : (
            <View style={styles.bubbleAvatarSpacer} />
          )}
          <View style={styles.otherBubbleWrap}>{bubbleContent}</View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  header: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, gap: 5 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: jakartaFont('extrabold'), fontSize: 27, lineHeight: 33, letterSpacing: -0.8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.25,
  },
  searchInput: { flex: 1, fontFamily, fontSize: 14.5, paddingVertical: 0 },
  cancelSearchBtn: { paddingVertical: 8, paddingHorizontal: 4 },
  cancelSearchText: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  inboxListStage: { flex: 1, position: 'relative' },
  pullHintFloating: {
    position: 'absolute',
    top: 2,
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
  },
  pullHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    boxShadow: '0 4px 12px rgba(18, 52, 114, 0.12)',
  },
  pullHintText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  resetSearchBtn: { marginTop: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  resetSearchText: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  list: { alignSelf: 'center', maxWidth: MaxContentWidth, width: '100%', padding: 20, paddingTop: 6, gap: 12 },
  thread: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  threadShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#10347A',
        shadowOpacity: 0.07,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
      default: { boxShadow: '0 4px 14px rgba(16, 52, 122, 0.06)' },
    }),
  },
  threadShadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 3 },
      default: { boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28)' },
    }),
  },
  threadAccentBar: {
    position: 'absolute',
    left: 0,
    top: 14,
    bottom: 14,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  avatarWrap: { position: 'relative' },
  avatarHalo: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarTypeCorner: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadRightMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatarFrame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarInitial: { fontFamily: jakartaFont('extrabold') },
  otherMessageRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '88%', alignSelf: 'flex-start' },
  otherBubbleWrap: { flexShrink: 1 },
  bubbleAvatarSpacer: { width: 28 },
  threadBody: { flex: 1, gap: 4 },
  threadTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  threadPreviewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  threadPreviewText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  threadBottomRow: { flexDirection: 'row', alignItems: 'center', marginTop: 1 },
  threadTitle: { flex: 1, fontFamily: jakartaFont('bold'), fontSize: 15.5, letterSpacing: -0.2 },
  threadTime: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  kindPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    maxWidth: '90%',
  },
  kindPillText: { fontFamily: jakartaFont('bold'), fontSize: 11 },
  unreadBadge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  unreadBadgeText: { fontFamily: jakartaFont('extrabold'), fontSize: 11.5 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  emptyIconWrap: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  empty: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 3 },
      default: { boxShadow: '0 2px 10px rgba(14, 36, 71, 0.06)' },
    }),
  },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chatHeaderText: { flex: 1, gap: 3 },
  chatTitle: { fontFamily: jakartaFont('bold'), fontSize: 16, letterSpacing: -0.2 },
  chatHeaderMetaRow: { flexDirection: 'row', alignItems: 'center' },
  chatHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    maxWidth: '100%',
  },
  chatHeaderBadgeText: { fontFamily: jakartaFont('bold'), fontSize: 11 },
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
  messagesInverted: { justifyContent: 'flex-end' },
  bubbleMinePress: { alignSelf: 'flex-end', maxWidth: '80%' },
  bubbleOtherPress: { alignSelf: 'flex-start', maxWidth: '100%' },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 9.5,
    borderRadius: 22,
    gap: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.07,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 1 },
      default: { boxShadow: '0 2px 8px rgba(14, 36, 71, 0.07)' },
    }),
  },
  bubbleWithImage: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: 18,
    overflow: 'hidden',
    gap: 0,
  },
  bubblePhotoOnly: {
    overflow: 'visible',
    borderRadius: 18,
    gap: 4,
  },
  bubbleImageWrap: {
    position: 'relative',
    width: 236,
    height: 178,
    overflow: 'hidden',
  },
  bubbleImageFull: {
    borderRadius: 18,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.12)',
  },
  bubbleImage: {
    width: '100%',
    height: '100%',
  },
  bubbleImageOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 18, 36, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleImageTimePill: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(8, 18, 36, 0.58)',
  },
  bubbleImageTimeText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 10.5,
    color: '#FFFFFF',
  },
  bubbleCaptionRow: {
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 8,
    maxWidth: 236,
  },
  senderWithImage: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  senderPhotoOnly: {
    paddingHorizontal: 4,
    marginBottom: 0,
  },
  bubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  bubbleContentInline: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  bubbleContentStack: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
  },
  bubbleMetaStacked: {
    alignSelf: 'flex-end',
  },
  bubbleBody: { fontFamily, fontSize: 15, lineHeight: 21 },
  sender: { fontFamily: jakartaFont('bold'), fontSize: 11.5, marginBottom: 1 },
  unreadDivider: { fontFamily, fontSize: 12, textAlign: 'center', alignSelf: 'center', borderRadius: 12, overflow: 'hidden', paddingVertical: 6, paddingHorizontal: 14, marginVertical: 8 },
  dateSeparatorWrap: { alignItems: 'center', marginVertical: 8 },
  dateSeparatorPill: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  dateSeparatorText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  photoPreviewBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
  },
  photoPreviewInner: {
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoPreviewThumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  photoPreviewTitle: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },
  photoPreviewSub: { fontFamily, fontSize: 12 },
  photoRemoveBtn: { padding: 4 },
  attachTray: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
  },
  attachTrayInner: {
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  attachOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  attachOptionText: { fontFamily: jakartaFont('bold'), fontSize: 13.5 },
  emojiTray: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  composerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  bubbleMetaInline: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 1 },
  bubbleTime: { fontFamily, fontSize: 11, lineHeight: 16 },
  deletedBubbleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deletedBubbleText: {
    fontFamily,
    fontStyle: 'italic',
    fontSize: 13.5,
    lineHeight: 19,
  },
  quickReplyStripWrap: {
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  quickReplyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 1,
  },
  quickReplyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickReplyText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
  },
  composerDock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -3 },
      },
      android: { elevation: 4 },
      default: { boxShadow: '0 -2px 12px rgba(14, 36, 71, 0.06)' },
    }),
  },
  composerOuter: {
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 9,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
  },
  composerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 24,
    borderWidth: 1.25,
    paddingLeft: 6,
    paddingRight: 14,
    paddingVertical: 4,
    minHeight: 46,
  },
  input: { flex: 1, fontFamily, paddingHorizontal: 6, paddingVertical: 8, fontSize: 15, maxHeight: 120 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roomOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.16,
        shadowRadius: 16,
        shadowOffset: { width: -6, height: 0 },
      },
      android: {
        elevation: 12,
      },
      default: {
        boxShadow: '-6px 0 20px rgba(0, 0, 0, 0.14)',
      },
    }),
  },
  scrollLatestWrap: {
    position: 'absolute',
    right: 16,
    bottom: 14,
    zIndex: 4,
  },
  scrollLatestBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.14,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 5,
      },
      default: {
        boxShadow: '0 4px 12px rgba(14, 36, 71, 0.14)',
      },
    }),
  },
});
