import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabNavigationOptions } from 'expo-router/js-tabs';

import { Icon } from '@/components/ui';
import { colors, fonts } from '@/theme';

/**
 * Shared bottom-tab styling for all three roles. The bar is given explicit room
 * for icon + label (Inter has a taller line height than the system font).
 */
export function useTabScreenOptions(): BottomTabNavigationOptions {
  const insets = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      height: 66 + insets.bottom,
      paddingTop: 6,
      paddingBottom: insets.bottom + 8,
    },
    sceneStyle: { backgroundColor: colors.background },
  };
}

export function tabIcon(name: string) {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon name={name} size={focused ? 23 : 22} color={color as string} />;
  }
  return TabIcon;
}
