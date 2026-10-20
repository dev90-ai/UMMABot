import { Tabs } from 'expo-router/js-tabs';

import { tabIcon, useTabScreenOptions } from '@/components/navigation/tabOptions';

export default function CounsellorTabs() {
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: tabIcon('grid') }} />
      <Tabs.Screen name="requests" options={{ title: 'Requests', tabBarIcon: tabIcon('inbox') }} />
      <Tabs.Screen name="appointments" options={{ title: 'Appointments', tabBarIcon: tabIcon('calendar') }} />
      <Tabs.Screen name="students" options={{ title: 'Students', tabBarIcon: tabIcon('users') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('user') }} />
    </Tabs>
  );
}
