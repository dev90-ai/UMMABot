import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

import { logger } from '@/lib/logger';
import type { Appointment, Exam, Preferences } from '@/types/domain';

/**
 * On-device scheduled reminders.
 * Notification text is deliberately discreet: lock screens may be visible to
 * others, so no mental-health details are ever included.
 *
 * IMPORTANT: since SDK 53, merely importing `expo-notifications` inside Expo Go
 * on Android throws. The module is therefore loaded lazily and skipped there;
 * reminders work on iOS Expo Go and in development/production builds.
 */

type NotificationsModule = typeof import('expo-notifications');

let cached: NotificationsModule | null | undefined;

export function notificationsSupported(): boolean {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android' && isRunningInExpoGo()) return false;
  return true;
}

function load(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  if (!notificationsSupported()) return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-notifications') as NotificationsModule;
  } catch (err) {
    logger.warn('notifications.unavailable', { err: err as Error });
    cached = null;
  }
  return cached;
}

const CHANNEL = 'reminders';
let configured = false;

async function configure(N: NotificationsModule) {
  if (configured) return;
  configured = true;
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: N.AndroidImportance.DEFAULT,
      lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE,
    });
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const N = load();
  if (!N) return false;
  try {
    await configure(N);
    const current = await N.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const req = await N.requestPermissionsAsync();
    return req.granted;
  } catch (err) {
    logger.warn('notifications.permission_failed', { err: err as Error });
    return false;
  }
}

export async function cancelAllLocalReminders() {
  const N = load();
  if (!N) return;
  try {
    await N.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore
  }
}

/** Prefix for reminders owned by syncReminders (so focus-timer alerts are never wiped). */
const SYNC_PREFIX = 'ummabot-sync-';

/**
 * Re-creates the scheduled reminders owned by the app's settings: daily
 * check-in, daily wellness activity, appointments and exams. Called after
 * sign-in and whenever preferences, bookings or exams change.
 */
export async function syncReminders(
  prefs: Preferences['notifications'],
  appointments: Appointment[],
  globallyEnabled = true,
  exams: Exam[] = [],
) {
  const N = load();
  if (!N) return;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled.filter((n) => n.identifier.startsWith(SYNC_PREFIX)).map((n) => N.cancelScheduledNotificationAsync(n.identifier)));
    if (!globallyEnabled) return;
    const wants = prefs.checkinReminders || prefs.appointmentReminders || prefs.recommendations || prefs.examReminders;
    if (!wants) return;
    if (!(await ensureNotificationPermission())) return;

    const daily = async (id: string, time: string, body: string) => {
      const [hour, minute] = time.split(':').map(Number);
      await N.scheduleNotificationAsync({
        identifier: SYNC_PREFIX + id,
        content: { title: 'UMMABot', body },
        trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
      });
    };
    const once = async (id: string, date: Date, title: string, body: string) => {
      if (date.getTime() <= Date.now()) return;
      await N.scheduleNotificationAsync({
        identifier: SYNC_PREFIX + id,
        content: { title, body },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
      });
    };

    if (prefs.checkinReminders) await daily('checkin', prefs.checkinReminderTime, 'A moment for your daily check-in.');
    if (prefs.recommendations) await daily('wellness', prefs.wellnessReminderTime ?? '13:00', 'Time for a short wellness break — try a 3-minute exercise.');

    if (prefs.appointmentReminders) {
      for (const a of appointments.filter((x) => x.status === 'scheduled')) {
        const time = new Date(a.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        await once(`appt-${a.id}`, new Date(new Date(a.startsAt).getTime() - 60 * 60_000), 'UMMABot reminder', `You have an appointment at ${time}.`);
      }
    }

    if (prefs.examReminders) {
      for (const e of exams) {
        const at = new Date(e.examAt);
        const eve = new Date(at);
        eve.setDate(eve.getDate() - 1);
        eve.setHours(18, 0, 0, 0);
        const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        await once(`exam-${e.id}-eve`, eve, 'Exam tomorrow', `${e.title} is tomorrow at ${time}. Rest well tonight — you've prepared.`);
        await once(`exam-${e.id}-2h`, new Date(at.getTime() - 2 * 60 * 60_000), 'Exam in 2 hours', `${e.title} starts at ${time}. Try the Pre-exam calm exercise before you go in.`);
      }
    }
  } catch (err) {
    logger.warn('notifications.sync_failed', { err: err as Error });
  }
}

/** Registers this device for server push notifications (installed app only, needs an EAS project id). */
export async function registerForPush(save: (token: string, platform: 'ios' | 'android') => Promise<void>) {
  const N = load();
  if (!N || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return;
  try {
    const Constants = (await import('expo-constants')).default;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return; // Run `eas init` to enable server push.
    if (!(await ensureNotificationPermission())) return;
    const { data } = await N.getExpoPushTokenAsync({ projectId });
    if (data) await save(data, Platform.OS);
  } catch (err) {
    logger.warn('notifications.push_register_failed', { err: err as Error });
  }
}

/** One-off reminder after `seconds` (e.g. end of a focus block). Returns an id to cancel it. */
export async function scheduleOneOff(seconds: number, title: string, body: string): Promise<string | null> {
  const N = load();
  if (!N || seconds < 1) return null;
  try {
    if (!(await ensureNotificationPermission())) return null;
    return await N.scheduleNotificationAsync({
      content: { title, body },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(seconds), repeats: false, channelId: CHANNEL },
    });
  } catch (err) {
    logger.warn('notifications.one_off_failed', { err: err as Error });
    return null;
  }
}

export async function cancelReminder(id: string | null) {
  const N = load();
  if (!N || !id) return;
  try {
    await N.cancelScheduledNotificationAsync(id);
  } catch {
    // ignore
  }
}
