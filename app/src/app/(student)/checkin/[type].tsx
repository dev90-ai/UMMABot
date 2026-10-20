import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { Button, EmptyState, Icon, ProgressBar, Screen, Text } from '@/components/ui';
import { getCheckin } from '@/data/checkins';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { CheckinType } from '@/types/domain';

export default function CheckinFlow() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const def = getCheckin(type);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const submit = useMutation(async () => {
    const result = await api.wellness.submitCheckin(type as CheckinType, answers);
    invalidate('checkins');
    router.replace(`/checkin/result/${result.id}`);
  });

  if (!def) {
    return (
      <Screen header="Check-in">
        <EmptyState title="Check-in not found" />
      </Screen>
    );
  }

  const q = def.questions[step];
  const isLast = step === def.questions.length - 1;
  const answered = answers[q.id] !== undefined;

  const choose = (value: number) => {
    void Haptics.selectionAsync().catch(() => undefined);
    setAnswers((a) => ({ ...a, [q.id]: value }));
    if (!isLast) setTimeout(() => setStep((s) => s + 1), 220);
  };

  return (
    <Screen
      header={def.title}
      onBack={() => (step > 0 ? setStep(step - 1) : router.back())}
      footer={
        isLast ? (
          <Button title="See my summary" onPress={() => submit.mutate()} loading={submit.loading} disabled={!answered} />
        ) : (
          <Button title="Next" variant="outline" iconRight="arrow-right" onPress={() => setStep(step + 1)} disabled={!answered} />
        )
      }
    >
      <View style={{ gap: spacing.sm }}>
        <Text variant="caption" color="textSecondary">
          Question {step + 1} of {def.questions.length}
        </Text>
        <ProgressBar value={(step + (answered ? 1 : 0)) / def.questions.length} />
      </View>

      <Animated.View key={q.id} entering={FadeInRight.duration(250)} style={{ gap: spacing.xl }}>
        <Text variant="title" accessibilityRole="header">
          {q.text}
        </Text>
        <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          {q.options.map((o) => {
            const selected = answers[q.id] === o.value;
            return (
              <Pressable
                key={o.label}
                onPress={() => choose(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={o.label}
                style={({ pressed }) => [styles.option, selected && styles.optionOn, pressed && { opacity: 0.85 }]}
              >
                <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
                <Text variant="bodyMedium" style={{ flex: 1 }}>
                  {o.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>

      <View style={styles.note}>
        <Icon name="lock" size={14} color={colors.textMuted} />
        <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
          Your answers are private. This is a reflection tool, not a diagnostic test.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
