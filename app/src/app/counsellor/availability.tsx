import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { BlockedTimes } from '@/components/counselling/BlockedTimes';
import { Button, Card, InfoNote, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { useMutation, useQuery } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { AvailabilitySlot } from '@/types/domain';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOURS = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

function HourPicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {HOURS.map((h) => (
          <Pressable key={h} onPress={() => onChange(h)} accessibilityRole="radio" accessibilityState={{ selected: h === value }} style={[styles.hour, h === value && styles.hourOn]}>
            <Text variant="caption" color={h === value ? 'textInverse' : 'text'}>
              {h}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export default function Availability() {
  const q = useQuery('counsellorAvailability', () => api.counsellor.getAvailability(), { refetchOnFocus: false });
  const [slots, setSlots] = useState<Record<number, AvailabilitySlot | null>>({});

  useEffect(() => {
    if (!q.data) return;
    const map: Record<number, AvailabilitySlot | null> = {};
    for (let d = 1; d <= 7; d++) map[d] = q.data.find((s) => s.weekday === d) ?? null;
    setSlots(map);
  }, [q.data]);

  const save = useMutation(async () => {
    await api.counsellor.setAvailability(Object.values(slots).filter(Boolean) as AvailabilitySlot[]);
    toast.success('Availability saved');
  });

  const set = (day: number, patch: Partial<AvailabilitySlot> | null) =>
    setSlots((s) => ({ ...s, [day]: patch === null ? null : { weekday: day as AvailabilitySlot['weekday'], start: '09:00', end: '13:00', ...s[day], ...patch } }));

  return (
    <Screen header="Availability" footer={<Button title="Save availability" onPress={() => save.mutate()} loading={save.loading} />}>
      <InfoNote icon="info">Set the hours when you are usually available for counselling sessions. Students book open slots inside these hours. Booked sessions and blocked times are removed automatically.</InfoNote>
      {q.loading ? (
        <SkeletonCard lines={5} />
      ) : (
        <Section title="Weekly hours">
        {DAYS.map((name, i) => {
          const day = i + 1;
          const slot = slots[day];
          return (
            <Card key={name} style={{ gap: spacing.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="subheading">{name}</Text>
                <Switch
                  value={!!slot}
                  onValueChange={(v) => set(day, v ? {} : null)}
                  trackColor={{ true: colors.primaryMid, false: colors.borderStrong }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={`Available on ${name}`}
                />
              </Row>
              {slot ? (
                <>
                  <HourPicker label="From" value={slot.start} onChange={(v) => set(day, { start: v })} />
                  <HourPicker label="Until" value={slot.end} onChange={(v) => set(day, { end: v })} />
                  {slot.start >= slot.end ? (
                    <Text variant="caption" color="danger">
                      End time must be after start time.
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text variant="caption" color="textMuted">
                  Unavailable
                </Text>
              )}
            </Card>
          );
        })}
        </Section>
      )}
      <BlockedTimes />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hour: { paddingHorizontal: spacing.md, height: 34, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  hourOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
