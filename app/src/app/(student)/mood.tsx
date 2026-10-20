import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, InfoNote, Input, Screen, Text } from '@/components/ui';
import { MoodSelector } from '@/components/wellness/MoodSelector';
import { SCALE_LABEL } from '@/data/labels';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { MoodLevel } from '@/types/domain';

type Scale = 1 | 2 | 3 | 4 | 5;

function ScalePicker({ label, labels, value, onChange }: { label: string; labels: Record<Scale, string>; value: Scale | null; onChange: (v: Scale | null) => void }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="subheading">{label}</Text>
      <View style={styles.scale} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {([1, 2, 3, 4, 5] as Scale[]).map((v) => {
          const selected = value === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={labels[v]}
              onPress={() => onChange(selected ? null : v)}
              style={[styles.scaleItem, selected && styles.scaleSelected]}
            >
              <Text variant="caption" align="center" color={selected ? 'textInverse' : 'textSecondary'} numberOfLines={2}>
                {labels[v]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function LogMood() {
  const params = useLocalSearchParams<{ mood?: string }>();
  const initial = Number(params.mood);
  const [mood, setMood] = useState<MoodLevel | null>(initial >= 1 && initial <= 5 ? (initial as MoodLevel) : null);
  const [stress, setStress] = useState<Scale | null>(null);
  const [sleep, setSleep] = useState<Scale | null>(null);
  const [note, setNote] = useState('');

  const save = useMutation(async () => {
    if (!mood) {
      toast.info('Choose how you are feeling first.');
      return;
    }
    await api.wellness.logMood({ mood, stress, sleepQuality: sleep, note: note.trim() ? note : null });
    invalidate('moods');
    toast.success('Check-in saved');
    router.back();
  });

  return (
    <Screen
      header="Daily check-in"
      keyboard
      footer={<Button title="Save check-in" onPress={() => save.mutate()} loading={save.loading} disabled={!mood} />}
    >
      <View style={{ gap: spacing.sm }}>
        <Text variant="title">How are you feeling?</Text>
        <MoodSelector value={mood} onChange={setMood} />
      </View>
      <ScalePicker label="Stress level (optional)" labels={SCALE_LABEL.stress} value={stress} onChange={setStress} />
      <ScalePicker label="Last night's sleep (optional)" labels={SCALE_LABEL.sleep} value={sleep} onChange={setSleep} />
      <Input
        label="Note (optional)"
        placeholder="What's on your mind? Only you can see this."
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
        showCount
        error={save.error?.fieldErrors?.note}
      />
      <InfoNote icon="lock">Your entries are private and are used only for your own wellbeing tracking. They are not a medical assessment.</InfoNote>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scale: { flexDirection: 'row', gap: spacing.xs + 2 },
  scaleItem: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 2,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
});
