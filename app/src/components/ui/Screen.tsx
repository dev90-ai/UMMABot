import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';
import { IconButton } from './Button';
import { Text } from './Text';

interface ScreenProps {
  children: ReactNode;
  /** Large page title for top-level tab screens. */
  title?: string;
  subtitle?: string;
  /** Compact header with a back button for pushed screens. */
  header?: string;
  headerRight?: ReactNode;
  titleRight?: ReactNode;
  onBack?: () => void;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  keyboard?: boolean;
  background?: string;
  /** Rendered above a tab bar: the tab bar already handles the bottom inset. */
  inTabs?: boolean;
}

export function Screen({
  children,
  title,
  subtitle,
  header,
  headerRight,
  titleRight,
  onBack,
  scroll = true,
  refreshing,
  onRefresh,
  contentStyle,
  footer,
  keyboard,
  background = colors.background,
  inTabs,
}: ScreenProps) {
  const safe = useSafeAreaInsets();
  const insets = inTabs ? { ...safe, bottom: 0 } : safe;

  const body = (
    <>
      {title ? (
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text variant="display" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="secondary" color="textSecondary" style={{ marginTop: 2 }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {titleRight}
        </View>
      ) : null}
      {children}
    </>
  );

  const content = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.huge + (footer ? 0 : insets.bottom) }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined
      }
    >
      {body}
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.content, contentStyle]}>{body}</View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: background, paddingTop: insets.top }]}>
      {header !== undefined ? (
        <View style={styles.header}>
          <IconButton icon="chevron-left" label="Go back" size={26} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
          <Text variant="subheading" numberOfLines={1} style={styles.headerTitle} accessibilityRole="header">
            {header}
          </Text>
          <View style={styles.headerRight}>{headerRight}</View>
        </View>
      ) : null}
      {keyboard ? (
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          {content}
          {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>{footer}</View> : null}
        </KeyboardAvoidingView>
      ) : (
        <>
          {content}
          {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>{footer}</View> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  headerTitle: { flex: 1, textAlign: 'center', marginHorizontal: spacing.sm },
  headerRight: { minWidth: 40, alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'flex-end' },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
