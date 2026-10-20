import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps } from 'react';

import { colors, typography, type TypographyVariant } from '@/theme';

type ColorKey = 'text' | 'textSecondary' | 'textMuted' | 'textInverse' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'accent';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: ColorKey;
  align?: 'left' | 'center' | 'right';
}

export function Text({ variant = 'body', color = 'text', align, style, ...rest }: TextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[typography[variant], { color: colors[color] }, align && { textAlign: align }, style]}
    />
  );
}

export type IconName = ComponentProps<typeof Feather>['name'];

export function Icon({ name, size = 20, color = colors.text, style }: { name: IconName | string; size?: number; color?: string; style?: ComponentProps<typeof Feather>['style'] }) {
  return <Feather name={name as IconName} size={size} color={color} style={style} accessibilityElementsHidden importantForAccessibility="no" />;
}
