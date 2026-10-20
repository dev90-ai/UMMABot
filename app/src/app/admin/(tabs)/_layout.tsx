import { Tabs } from 'expo-router/js-tabs';

import { tabIcon, useTabScreenOptions } from '@/components/navigation/tabOptions';

export default function AdminTabs() {
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs screenOptions={{ ...screenOptions, tabBarLabelStyle: [screenOptions.tabBarLabelStyle, { fontSize: 10, letterSpacing: -0.2 }], tabBarItemStyle: { paddingHorizontal: 0 } }}>
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: tabIcon('grid') }} />
      <Tabs.Screen name="users" options={{ title: 'Users', tabBarIcon: tabIcon('users') }} />
      <Tabs.Screen name="counselling" options={{ title: 'Counselling', tabBarIcon: tabIcon('calendar') }} />
      <Tabs.Screen name="resources" options={{ title: 'Resources', tabBarIcon: tabIcon('book-open') }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics', tabBarIcon: tabIcon('bar-chart-2') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
