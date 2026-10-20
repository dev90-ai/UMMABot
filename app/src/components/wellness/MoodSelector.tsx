import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { MOOD_LABEL } from '@/data/labels';
import { colors, moodColors, radius, spacing } from '@/theme';
import type { MoodLevel } from '@/types/domain';

const LEVELS: MoodLevel[] = [1, 2, 3, 4, 5];

/** Five-point mood picker. Each level shows a small signal-strength glyph and a label. */
export function MoodSelector({ value, onChange, compact }: { value: MoodLevel | null; onChange: (m: MoodLevel) => void; compact?: boolean }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="How are you feeling today?">
      {LEVELS.map((m) => {
        const selected = value === m;
        return (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={MOOD_LABEL[m]}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              onChange(m);
            }}
            style={({ pressed }) => [
              styles.item,
              compact && styles.itemCompact,
              selected && { borderColor: moodColors[m], backgroundColor: `${moodColors[m]}14` },
              pressed && { opacity: 0.8 },
            ]}
          >
            <View style={styles.glyph}>
              {LEVELS.map((b) => (
                <View
                  key={b}
                  style={[
                    styles.bar,
                    { height: 4 + b * 3, backgroundColor: b <= m ? moodColors[m] : colors.border },
                  ]}
                />
              ))}
            </View>
            <Text variant="caption" color={selected ? 'text' : 'textSecondary'} align="center" numberOfLines={2} style={selected ? styles.bold : undefined}>
              {MOOD_LABEL[m]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  item: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: 2,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: 78,
  },
  itemCompact: { minHeight: 70, paddingVertical: spacing.sm + 2 },
  glyph: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 20 },
  bar: { width: 4, borderRadius: 1 },
  bold: { fontFamily: 'Inter_600SemiBold' },
});
