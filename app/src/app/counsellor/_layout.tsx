import { Stack } from 'expo-router';
import { useEffect } from 'react';

import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { registerForPush } from '@/services/localNotifications';
import { colors } from '@/theme';

export default function CounsellorLayout() {
  const profile = useProfile();
  // Server push for new bookings, safety alerts and moderation items (installed app only).
  useEffect(() => {
    void registerForPush((token, platform) => api.notifications.registerPushToken(token, platform));
  }, [profile.id]);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
