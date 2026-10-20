import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Input, Segmented, Text } from '@/components/ui';
import { MODE_LABEL } from '@/data/labels';
import { addDays, monthShort, toLocalDateString, weekdayShort } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';
import type { CounsellingRequest, SessionMode } from '@/types/domain';

const SLOTS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const DEFAULT_LOCATION: Record<SessionMode, string> = {
  in_person: 'Counselling Office, Room 4',
  video: 'Video link sent by email',
  phone: 'Counsellor will call you',
};

/** Picks date, time, duration, mode and location for an appointment. */
export function ScheduleForm({
  request,
  loading,
  onSubmit,
  error,
}: {
  request: CounsellingRequest;
  loading: boolean;
  error?: string;
  onSubmit: (v: { startsAt: string; durationMin: number; mode: SessionMode; location: string }) => void;
}) {
  const dates = useMemo(() => {
    const out: Date[] = [];
    for (let i = 0; out.length < 14; i++) {
      const d = addDays(new Date(), i);
      if (d.getDay() !== 0 && d.getDay() !== 6) out.push(d);
    }
    return out;
  }, []);
  const preferred = dates.find((d) => toLocalDateString(d) >= request.preferredDate) ?? dates[1] ?? dates[0];
  const [day, setDay] = useState<Date>(preferred);
  const [slot, setSlot] = useState<string>(request.preferredTime === 'morning' ? '10:00' : request.preferredTime === 'afternoon' ? '14:00' : '16:00');
  const [duration, setDuration] = useState<'30' | '50' | '60'>('50');
  const [mode, setMode] = useState<SessionMode>(request.preferredMode);
  const [location, setLocation] = useState(DEFAULT_LOCATION[request.preferredMode]);

  const startsAt = useMemo(() => {
    const d = new Date(day);
    const [h, m] = slot.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }, [day, slot]);
  const past = startsAt.getTime() <= Date.now();

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Date
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {dates.map((d) => {
            const on = d.toDateString() === day.toDateString();
            return (
              <Pressable key={d.toISOString()} onPress={() => setDay(d)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.date, on && styles.on]}>
                <Text variant="caption" color={on ? 'textInverse' : 'textMuted'}>
                  {weekdayShort(d)}
                </Text>
                <Text variant="subheading" color={on ? 'textInverse' : 'text'}>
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
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Time
        </Text>
        <View style={styles.slots}>
          {SLOTS.map((s) => {
            const on = s === slot;
            return (
              <Pressable key={s} onPress={() => setSlot(s)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.slot, on && styles.on]}>
                <Text variant="label" color={on ? 'textInverse' : 'text'}>
                  {s}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Duration
        </Text>
        <Segmented
          value={duration}
          onChange={setDuration}
          options={[
            { value: '30', label: '30 min' },
            { value: '50', label: '50 min' },
            { value: '60', label: '60 min' },
          ]}
        />
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Session type
        </Text>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setLocation(DEFAULT_LOCATION[m]);
          }}
          options={(Object.keys(MODE_LABEL) as SessionMode[]).map((k) => ({ value: k, label: MODE_LABEL[k] }))}
        />
      </View>
      <Input label="Location / meeting details" value={location} onChangeText={setLocation} maxLength={120} error={error} />
      {past ? (
        <Text variant="caption" color="danger">
          Choose a time in the future.
        </Text>
      ) : null}
      <Button
        title="Confirm appointment"
        icon="calendar"
        disabled={past}
        loading={loading}
        onPress={() => onSubmit({ startsAt: startsAt.toISOString(), durationMin: Number(duration), mode, location })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  date: { width: 56, paddingVertical: spacing.sm + 2, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: { width: '18.2%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
