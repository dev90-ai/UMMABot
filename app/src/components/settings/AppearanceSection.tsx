import { usePathname } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Section, Text } from '@/components/ui';
import { applyThemePreference, colors, colorScheme, getThemePreference, radius, spacing, type ThemePreference } from '@/theme';

const OPTIONS: { value: ThemePreference; label: string; hint: string; icon: string }[] = [
  { value: 'system', label: 'System default', hint: 'Match your phone’s setting', icon: 'smartphone' },
  { value: 'light', label: 'Light', hint: 'Bright surfaces with UMMA navy', icon: 'sun' },
  { value: 'dark', label: 'Dark', hint: 'Easier on the eyes at night', icon: 'moon' },
];

/** Appearance picker shown on every role's settings page. */
export function AppearanceSection() {
  const pathname = usePathname();
  const [current, setCurrent] = useState<ThemePreference>(getThemePreference());
  const [applying, setApplying] = useState<ThemePreference | null>(null);

  const choose = async (value: ThemePreference) => {
    if (value === current || applying) return;
    setCurrent(value);
    setApplying(value);
    // Brief reload rebuilds every screen with the new palette, then returns here.
    await applyThemePreference(value, pathname);
  };

  return (
    <Section title="Appearance">
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Appearance">
        {OPTIONS.map((o, i) => {
          const selected = current === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => void choose(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${o.label}. ${o.hint}`}
              style={({ pressed }) => [styles.row, i < OPTIONS.length - 1 && styles.border, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <View style={[styles.icon, selected && { backgroundColor: colors.primarySoft }]}>
                <Icon name={o.icon} size={18} color={selected ? colors.primary : colors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyMedium">{o.label}</Text>
                <Text variant="caption" color="textMuted">
                  {o.value === 'system' ? `${o.hint} (currently ${colorScheme})` : o.hint}
                </Text>
              </View>
              {applying === o.value ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <View style={[styles.radio, selected && { borderColor: colors.primary }]}>{selected ? <View style={styles.dot} /> : null}</View>
              )}
            </Pressable>
          );
        })}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 60 },
  border: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: radius.sm + 2, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
});
