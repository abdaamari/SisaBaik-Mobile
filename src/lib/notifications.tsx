import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './auth';
import { notificationData } from './feature-rules';
import { useMobilePush } from './mobile-push';
import { supabase } from './supabase';

export type Notification = {
  id: string; title: string; message: string | null; type: string;
  data: unknown; read: boolean; created_at: string;
};

function useNotificationState() {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  useMobilePush(userId, profile?.role);
  const [inboxUser, setInboxUser] = useState(userId);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (inboxUser !== userId) {
    setInboxUser(userId);
    setNotifications([]);
    setError(null);
  }
  const request = useRef<AbortController | null>(null);
  const owner = useRef(userId);
  const refresh = useCallback(async () => {
    if (!userId || owner.current !== userId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const unread: Notification[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await supabase.from('notifications').select('*')
          .eq('user_id', userId).eq('read', false).order('created_at', { ascending: false }).order('id')
          .range(offset, offset + 99).abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error) throw new Error(error.message);
        unread.push(...data);
        if (data.length < 100) break;
      }
      setNotifications([...new Map(unread.map(n => [n.id, n])).values()]);
      setError(null);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Notifikasi gagal dimuat.');
    }
  }, [userId]);
  useEffect(() => {
    let active = true;
    owner.current = userId;
    if (!userId) return;
    const checkExpiry = async () => {
      const { error } = await supabase.rpc('check_my_expiry_alerts');
      if (!active) return;
      await refresh();
      if (error && active) setError(error.message);
    };
    void checkExpiry();
    const channel = supabase.channel(`mobile-notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, refresh)
      .subscribe(status => { if (status === 'SUBSCRIBED') void refresh(); });
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void checkExpiry(); });
    return () => { active = false; owner.current = undefined; request.current?.abort(); listener.remove(); void supabase.removeChannel(channel); };
  }, [userId, refresh]);
  const markRead = useCallback(async (ids?: string[]) => {
    if (!userId || owner.current !== userId || ids?.length === 0) return;
    let query = supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false);
    if (ids) query = query.in('id', ids);
    const { error } = await query;
    if (error) throw new Error(error.message);
    if (owner.current !== userId) return;
    request.current?.abort();
    setNotifications(current => current.filter(n => ids && !ids.includes(n.id)));
    await refresh();
  }, [userId, refresh]);
  return {
    notifications, error, refresh, markRead,
    unreadCount: notifications.length,
    unreadChatCount: notifications.filter(n => typeof notificationData(n.data).chat_thread_id === 'string').length,
  };
}

const Context = createContext<ReturnType<typeof useNotificationState> | null>(null);
export function NotificationsProvider({ children }: { children: ReactNode }) {
  // Keep the router mounted when a recovery link establishes its temporary session.
  return <Context.Provider value={useNotificationState()}>{children}</Context.Provider>;
}
export function useNotifications() {
  const value = useContext(Context);
  if (!value) throw new Error('NotificationsProvider diperlukan');
  return value;
}
