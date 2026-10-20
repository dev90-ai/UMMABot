import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, shadow, spacing } from '@/theme';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  padding?: number;
  tone?: 'default' | 'muted' | 'primary' | 'danger' | 'warning' | 'info' | 'success';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  elevated?: boolean;
}

const TONES = {
  default: { bg: colors.surface, border: colors.border },
  muted: { bg: colors.surfaceMuted, border: colors.surfaceMuted },
  primary: { bg: colors.brand, border: colors.brand },
  danger: { bg: colors.dangerSoft, border: colors.dangerBorder },
  warning: { bg: colors.warningSoft, border: colors.warningBorder },
  info: { bg: colors.infoSoft, border: colors.infoBorder },
  success: { bg: colors.successSoft, border: colors.successBorder },
};

export function Card({ children, onPress, style, padding = spacing.lg, tone = 'default', accessibilityLabel, accessibilityHint, elevated = true }: CardProps) {
  const t = TONES[tone];
  const base = [styles.card, { padding, backgroundColor: t.bg, borderColor: t.border }, elevated && tone === 'default' && shadow.sm];
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [...base, pressed && { opacity: 0.85 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[...base, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
