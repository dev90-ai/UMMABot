import { Platform, type TextStyle, type ViewStyle } from 'react-native';

import { resolveScheme } from './preference';

export { applyThemePreference, consumeReturnTo, getThemePreference, type ThemePreference } from './preference';

/**
 * UMMABot design tokens, based on the UMMA University brand:
 *   UMMA navy  #012A56 · UMMA green #58A754 / #409949 · logo blue #086CB7
 * Colour is reserved for navigation, status, primary actions, charts and alerts.
 *
 * Two palettes share the same keys. The active one is chosen synchronously at
 * startup from the saved appearance preference (see ./preference.ts).
 */
const light = {
  /** Interactive accent: buttons, links, active tabs, selected states. */
  primary: '#012A56',
  primaryDark: '#011D3D',
  primaryMid: '#0A4A8A',
  primarySoft: '#E6EDF6',
  primaryTint: '#F2F6FB',
  /** Solid brand fill that always carries white content (splash, hero cards, own chat bubbles). */
  brand: '#012A56',
  brandGreen: '#58A754',
  accent: '#3E9A45',
  accentSoft: '#E7F3E6',

  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EFF2F6',
  border: '#E1E6EE',
  borderStrong: '#C9D2DE',
  overlay: 'rgba(1, 21, 43, 0.5)',

  text: '#0B1A2E',
  textSecondary: '#4A5A6E',
  textMuted: '#7F8DA0',
  textInverse: '#FFFFFF',

  success: '#2E8540',
  successSoft: '#E7F4EA',
  successBorder: '#C9E6D0',
  warning: '#A86A12',
  warningSoft: '#FBF2E1',
  warningBorder: '#F1DDB5',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  dangerBorder: '#F5D0CC',
  info: '#086CB7',
  infoSoft: '#E6F1FA',
  infoBorder: '#C7DEF2',

  chart: ['#012A56', '#58A754', '#086CB7', '#C9A66B', '#9C7FB8'],
};

const dark: typeof light = {
  primary: '#4C93E0',
  primaryDark: '#CFE1F6',
  primaryMid: '#6AA6E6',
  primarySoft: '#16304F',
  primaryTint: '#112640',
  brand: '#0D3566',
  brandGreen: '#6CBF67',
  accent: '#6CBF67',
  accentSoft: '#173320',

  background: '#08111F',
  surface: '#0F1B2D',
  surfaceMuted: '#17253A',
  border: '#22334B',
  borderStrong: '#32475F',
  overlay: 'rgba(0, 0, 0, 0.62)',

  text: '#E7EEF7',
  textSecondary: '#A7B6C9',
  textMuted: '#72859D',
  textInverse: '#FFFFFF',

  success: '#5CC07A',
  successSoft: '#11301E',
  successBorder: '#1F4A30',
  warning: '#E3A84A',
  warningSoft: '#33270F',
  warningBorder: '#57421A',
  danger: '#F07167',
  dangerSoft: '#3A1715',
  dangerBorder: '#5E2622',
  info: '#5AA8EC',
  infoSoft: '#10263F',
  infoBorder: '#1D3D61',

  chart: ['#4C93E0', '#6CBF67', '#5AA8EC', '#D9B57A', '#B49AD0'],
};

export const colorScheme = resolveScheme();
export const isDark = colorScheme === 'dark';
export const colors = isDark ? dark : light;

/** Muted 5-point mood scale (1 = very low … 5 = very good). */
export const moodColors: Record<1 | 2 | 3 | 4 | 5, string> = isDark
  ? { 1: '#D27A6F', 2: '#D9A066', 3: '#8C9AA4', 4: '#6CBF8E', 5: '#58A754' }
  : { 1: '#B65A4F', 2: '#C88C4E', 3: '#8C9AA4', 4: '#4E9A6A', 5: '#2E7D3E' };

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  subheading: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  secondary: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export const shadow: Record<'sm' | 'md', ViewStyle> = {
  sm: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000000', shadowOpacity: isDark ? 0.3 : 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
    default: { elevation: 1 },
  })!,
  md: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000000', shadowOpacity: isDark ? 0.4 : 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
    default: { elevation: 3 },
  })!,
};

export const theme = { colors, spacing, radius, typography, fonts, shadow, moodColors };
export type Theme = typeof theme;
