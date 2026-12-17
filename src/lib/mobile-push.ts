import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import type { DevicePushToken, NotificationResponse } from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import type { Role } from './auth';
import { notificationData } from './feature-rules';
import { supabase } from './supabase';

export function notificationDestination(role: Role, notification: { type: string; data: unknown }): Href | null {
  const data = notificationData(notification.data);
  if (typeof data.chat_thread_id === 'string') {
    return { pathname: `/${role}/messages`, params: { thread: data.chat_thread_id } };
  }
  if (typeof data.donation_id === 'string' && role !== 'admin') {
    return { pathname: `/${role}/donation/[id]`, params: { id: data.donation_id } };
  }
  return notification.type === 'new_donation' && role === 'partner' ? '/partner/donations' : null;
}

export function useMobilePush(userId: string | undefined, role: Role | undefined) {
  const router = useRouter();
  useEffect(() => {
    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!userId || !role || !projectId || Platform.OS === 'web' || isRunningInExpoGo()) return;
    if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidPush) return;

    const controller = new AbortController();
    const { signal } = controller;
    const subscriptions: { remove: () => void }[] = [];
    const setup = async () => {
      const push = await import('expo-notifications');
      if (signal.aborted) return;
      if (Platform.OS === 'android') {
        await push.setNotificationChannelAsync('sisabaik', {
          name: 'SisaBaik', importance: push.AndroidImportance.HIGH,
        });
      }
      if (signal.aborted) return;
      let registered: string | null | undefined;
      const sync = async (devicePushToken?: DevicePushToken) => {
        try {
          let permission = await push.getPermissionsAsync();
          if (signal.aborted) return;
          if (permission.status === 'undetermined') permission = await push.requestPermissionsAsync();
          if (signal.aborted) return;
          if (permission.granted && registered && !devicePushToken) return;
          const token = permission.granted
            ? (await push.getExpoPushTokenAsync({ projectId, devicePushToken })).data : null;
          if (signal.aborted || token === registered) return;
          const { error } = await supabase.rpc('set_push_token', { p_token: token }).abortSignal(signal);
          if (error) throw error;
          registered = token;
        } catch {
          if (!signal.aborted) console.warn('Pendaftaran notifikasi akan dicoba lagi saat aplikasi aktif.');
        }
      };

      let lastId: string | undefined;
      const open = async (response: NotificationResponse) => {
        const contentData = response.notification.request.content.data;
        if (typeof contentData?.pickup_reminder_order_id === 'string' && !signal.aborted) {
          push.clearLastNotificationResponse();
          if (role === 'partner') router.navigate('/partner/orders');
          return;
        }
        const id = contentData?.notification_id;
        if (typeof id !== 'string' || lastId === id || signal.aborted) return;
        lastId = id;
        push.clearLastNotificationResponse();
        // Resolve the destination from the signed-in user's inbox, never from a push URL.
        const { data, error } = await supabase.from('notifications').select('type,data')
          .eq('user_id', userId).eq('id', id).abortSignal(signal).maybeSingle();
        if (signal.aborted) return;
        if (error) return router.navigate('/notifications');
        if (!data) return;
        router.navigate(notificationDestination(role, data) ?? '/notifications');
        await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('id', id);
      };
      subscriptions.push(
        push.addNotificationResponseReceivedListener(open),
        push.addPushTokenListener(sync),
        AppState.addEventListener('change', state => { if (state === 'active') void sync(); }),
      );
      const response = push.getLastNotificationResponse();
      if (response) void open(response);
      void sync();
    };
    void setup().catch(() => console.warn('Notifikasi perangkat belum tersedia.'));
    return () => {
      controller.abort();
      subscriptions.forEach(subscription => subscription.remove());
    };
  }, [userId, role, router]);
}
