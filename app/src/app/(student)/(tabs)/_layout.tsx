import { Tabs } from 'expo-router/js-tabs';

import { tabIcon, useTabScreenOptions } from '@/components/navigation/tabOptions';

export default function StudentTabs() {
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', tabBarIcon: tabIcon('message-circle') }} />
      <Tabs.Screen name="wellness" options={{ title: 'Wellness', tabBarIcon: tabIcon('activity') }} />
      <Tabs.Screen name="resources" options={{ title: 'Resources', tabBarIcon: tabIcon('book-open') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('user') }} />
    </Tabs>
  );
}
