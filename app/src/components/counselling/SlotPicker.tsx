import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateChips, ErrorState, Skeleton, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { formatTime, toLocalDateString } from '@/lib/dates';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { BookableSlot } from '@/types/domain';

export const BOOKING_WINDOW_DAYS = 21;

/**
 * Date strip + time-slot grid built from REAL availability (counsellor hours
 * minus existing bookings and blocked time). Dates with no free slots are
 * disabled.
 */
export function SlotPicker({
  counsellorId,
  value,
  onChange,
  onAvailability,
}: {
  counsellorId: string | null;
  value: BookableSlot | null;
  onChange: (slot: BookableSlot | null) => void;
  /** Reports whether any slot exists in the booking window (for the waiting-list prompt). */
  onAvailability?: (hasSlots: boolean) => void;
}) {
  const from = toLocalDateString(new Date());
  const slots = useQuery(`slots:${counsellorId ?? 'any'}`, () => api.booking.getSlots(counsellorId, from, BOOKING_WINDOW_DAYS), { staleMs: 20_000 });
  const [date, setDate] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, BookableSlot[]>();
    for (const s of slots.data ?? []) {
      const key = toLocalDateString(new Date(s.startsAt));
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return map;
  }, [slots.data]);

  // Pick the first date with availability; reset when the counsellor changes.
  useEffect(() => {
    if (!slots.data) return;
    onAvailability?.(slots.data.length > 0);
    if (!date || !byDate.has(date)) setDate(byDate.keys().next().value ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.data, counsellorId]);

  if (slots.loading) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Skeleton height={70} />
        <Skeleton height={96} />
      </View>
    );
  }
  if (slots.error) return <ErrorState message={slots.error.message} onRetry={slots.refetch} />;
  if (!slots.data?.length) return null;

  const daySlots = date ? (byDate.get(date) ?? []) : [];

  return (
    <View style={{ gap: spacing.lg }}>
      <DateChips
        label="Date"
        value={date}
        days={BOOKING_WINDOW_DAYS}
        isEnabled={(d) => byDate.has(d)}
        onChange={(d) => {
          setDate(d);
          onChange(null);
        }}
      />
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Available times
        </Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {daySlots.map((s) => {
            const on = value?.startsAt === s.startsAt && value.counsellorId === s.counsellorId;
            return (
              <Pressable
                key={`${s.counsellorId}-${s.startsAt}`}
                onPress={() => onChange(s)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${formatTime(s.startsAt)}${counsellorId ? '' : ` with ${s.counsellorName}`}`}
                style={[styles.slot, on && styles.on, !counsellorId && styles.slotWide]}
              >
                <Text variant="label" color={on ? 'textInverse' : 'text'}>
                  {formatTime(s.startsAt)}
                </Text>
                {!counsellorId ? (
                  <Text variant="caption" color={on ? 'textInverse' : 'textMuted'} numberOfLines={1}>
                    {s.counsellorName.replace(/^Dr\.?\s+/, 'Dr ')}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    width: '31.5%',
    minHeight: 44,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  slotWide: { width: '48.5%' },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
});
