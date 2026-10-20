import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toast, type ToastMessage } from '@/lib/toast';
import { colors, radius, shadow, spacing } from '@/theme';
import { Icon, Text } from './Text';

const ICON = { success: 'check-circle', error: 'alert-circle', info: 'info' } as const;
const COLOR = { success: colors.success, error: colors.danger, info: colors.info } as const;

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ToastMessage[]>([]);

  useEffect(
    () =>
      toast.subscribe((t) => {
        setItems((prev) => [...prev.slice(-2), t]);
        setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), t.kind === 'error' ? 5000 : 3000);
      }),
    [],
  );

  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + spacing.sm }]}>
      {items.map((t) => (
        <Animated.View key={t.id} entering={FadeInUp.duration(200)} exiting={FadeOutUp.duration(200)} style={[styles.toast, shadow.md]} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Icon name={ICON[t.kind]} size={18} color={COLOR[t.kind]} />
          <Text variant="secondary" style={styles.text}>
            {t.message}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.lg, right: spacing.lg, gap: spacing.sm, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: { flex: 1 },
});
