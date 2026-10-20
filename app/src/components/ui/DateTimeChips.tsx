import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { addDays, monthShort, toLocalDateString, weekdayShort } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';

/** Horizontal strip of upcoming dates (YYYY-MM-DD values). */
export function DateChips({
  value,
  onChange,
  days = 60,
  startOffset = 0,
  isEnabled,
  label,
}: {
  value: string | null;
  onChange: (date: string) => void;
  days?: number;
  startOffset?: number;
  isEnabled?: (date: string) => boolean;
  label?: string;
}) {
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => addDays(new Date(), i + startOffset)), [days, startOffset]);
  return (
    <View style={{ gap: spacing.sm }}>
      {label ? (
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
        {dates.map((d) => {
          const iso = toLocalDateString(d);
          const on = value === iso;
          const enabled = isEnabled ? isEnabled(iso) : true;
          return (
            <Pressable
              key={iso}
              disabled={!enabled}
              onPress={() => onChange(iso)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: !enabled }}
              accessibilityLabel={`${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}${enabled ? '' : ', no availability'}`}
              style={[styles.date, on && styles.on, !enabled && styles.disabled]}
            >
              <Text variant="caption" color={on ? 'textInverse' : 'textMuted'}>
                {weekdayShort(d)}
              </Text>
              <Text variant="subheading" color={on ? 'textInverse' : enabled ? 'text' : 'textMuted'}>
                {d.getDate()}
              </Text>
              <Text variant="caption" color={on ? 'textInverse' : 'textMuted'}>
                {monthShort(d)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Grid of times ("HH:MM"). */
export function TimeChips({
  value,
  onChange,
  from = '07:00',
  to = '20:00',
  stepMin = 30,
  label,
}: {
  value: string | null;
  onChange: (time: string) => void;
  from?: string;
  to?: string;
  stepMin?: number;
  label?: string;
}) {
  const times = useMemo(() => {
    const [fh, fm] = from.split(':').map(Number);
    const [th, tm] = to.split(':').map(Number);
    const out: string[] = [];
    for (let m = fh * 60 + fm; m <= th * 60 + tm; m += stepMin) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    return out;
  }, [from, to, stepMin]);
  return (
    <View style={{ gap: spacing.sm }}>
      {label ? (
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={styles.times}>
        {times.map((t) => {
          const on = t === value;
          return (
            <Pressable key={t} onPress={() => onChange(t)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.time, on && styles.on]}>
              <Text variant="label" color={on ? 'textInverse' : 'text'}>
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Combines a YYYY-MM-DD date and HH:MM time (device local time) into an ISO timestamp. */
export function combineDateTime(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi, 0, 0).toISOString();
}

const styles = StyleSheet.create({
  date: { width: 56, paddingVertical: spacing.sm + 2, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  disabled: { opacity: 0.45 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  time: { width: '22.5%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
