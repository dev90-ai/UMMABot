import { Stack } from 'expo-router';
import { useEffect } from 'react';

import { useExams, useMyAppointments, useSettings } from '@/hooks/queries';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { registerForPush, syncReminders } from '@/services/localNotifications';
import { colors } from '@/theme';

export default function StudentLayout() {
  const profile = useProfile();
  const notif = profile.preferences.notifications;
  const appts = useMyAppointments();
  const exams = useExams();
  const settings = useSettings();

  // Keep on-device reminders in line with preferences, bookings and exams.
  const key = JSON.stringify([notif, appts.data?.map((a) => [a.id, a.startsAt, a.status]), exams.data?.map((e) => [e.id, e.examAt]), settings.data?.notificationsEnabled]);
  useEffect(() => {
    if (!appts.data || !exams.data) return;
    void syncReminders(notif, appts.data, settings.data?.notificationsEnabled ?? true, exams.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Server push notifications (installed app with an EAS project id).
  useEffect(() => {
    void registerForPush((token, platform) => api.notifications.registerPushToken(token, platform));
  }, [profile.id]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="mood" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
