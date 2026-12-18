import { Platform } from 'react-native';

import type { Language } from './i18n';

const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const MIN_DELAY_MS = 15 * 1000;

let handlerConfigured = false;

export function pickupReminderId(orderId: string) {
  return `pickup-expiry-${orderId}`;
}

/**
 * Compute when the local reminder should fire before expiry.
 * Prefers 30 minutes before expiry; falls back to 10 minutes before expiry
 * if claimed with less than 30 minutes remaining.
 */
export function computePickupReminderFireAt(
  expiryTime: string,
  nowMs = Date.now()
): { fireAtMs: number; leadMinutes: number } | null {
  const expiryMs = Date.parse(expiryTime);
  if (!Number.isFinite(expiryMs)) return null;

  const atThirty = expiryMs - THIRTY_MINUTES_MS;
  if (atThirty > nowMs + MIN_DELAY_MS) {
    return { fireAtMs: atThirty, leadMinutes: 30 };
  }

  const atTen = expiryMs - TEN_MINUTES_MS;
  if (atTen > nowMs + MIN_DELAY_MS) {
    return { fireAtMs: atTen, leadMinutes: 10 };
  }

  return null;
}

export async function schedulePickupReminder({
  orderId,
  foodName,
  expiryTime,
  lang,
}: {
  orderId: string;
  foodName: string;
  expiryTime: string;
  lang: Language;
}): Promise<{ scheduled: boolean; leadMinutes?: number }> {
  if (Platform.OS === 'web') return { scheduled: false };

  const plan = computePickupReminderFireAt(expiryTime);
  if (!plan) return { scheduled: false };

  try {
    const Notifications = await import('expo-notifications');

    if (!handlerConfigured) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      handlerConfigured = true;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('sisabaik', {
        name: 'SisaBaik',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (permission.status === 'undetermined') {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return { scheduled: false };

    const identifier = pickupReminderId(orderId);
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});

    const title =
      lang === 'en' ? 'Pickup reminder ⏰' : 'Pengingat jemput makanan ⏰';
    const body =
      lang === 'en'
        ? `${foodName} should be picked up within ${plan.leadMinutes} minutes before best-before time.`
        : `${foodName} perlu dijemput dalam ${plan.leadMinutes} menit sebelum batas layak konsumsi.`;

    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title,
        body,
        sound: true,
        data: {
          pickup_reminder_order_id: orderId,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(plan.fireAtMs),
        channelId: 'sisabaik',
      },
    });

    return { scheduled: true, leadMinutes: plan.leadMinutes };
  } catch {
    return { scheduled: false };
  }
}

export async function cancelPickupReminder(orderId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelScheduledNotificationAsync(pickupReminderId(orderId));
  } catch {
    // Ignore if notification was already fired or permissions unavailable.
  }
}

/**
 * Cancel all scheduled local reminders and clear delivered notifications
 * when signing out or switching accounts on the same device.
 */
export async function clearDeviceNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Notifications = await import('expo-notifications');
    await Promise.allSettled([
      Notifications.cancelAllScheduledNotificationsAsync(),
      Notifications.dismissAllNotificationsAsync(),
    ]);
  } catch {
    // Ignore if notifications module is unavailable.
  }
}
