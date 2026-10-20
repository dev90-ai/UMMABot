import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/theme';
import { Icon, Text } from './Text';

export interface SheetAction {
  label: string;
  icon?: string;
  onPress: () => void;
  destructive?: boolean;
}

/** Bottom sheet with a list of actions, or arbitrary children. */
export function ActionSheet({
  visible,
  onClose,
  title,
  actions,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions?: SheetAction[];
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.handle} />
        {title ? (
          <Text variant="subheading" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {actions?.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            onPress={() => {
              onClose();
              setTimeout(a.onPress, 250);
            }}
            style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfaceMuted }]}
          >
            {a.icon ? <Icon name={a.icon} size={19} color={a.destructive ? colors.danger : colors.textSecondary} /> : null}
            <Text variant="bodyMedium" color={a.destructive ? 'danger' : 'text'}>
              {a.label}
            </Text>
          </Pressable>
        ))}
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  title: { paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    height: 52,
    borderRadius: radius.md,
  },
});
