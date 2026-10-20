import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';

import { Badge, Button, Card, EmptyState, Icon, IconCircle, ProgressBar, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { BreathingGuide } from '@/components/wellness/BreathingGuide';
import { EXERCISE_KIND_ICON, EXERCISE_KIND_LABEL } from '@/data/exercises';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

export default function ExercisePlayer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: ex, loading, error } = useQuery(`exercise:${id}`, () => api.content.getExercise(id), { staleMs: 5 * 60_000 });
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  // Completed exercises count towards wellness challenges and the dashboard.
  useEffect(() => {
    if (!done || !ex) return;
    void api.wellness
      .logActivity({ kind: 'exercise', refId: ex.id, durationMin: ex.durationMin })
      .then(() => invalidate('activities'))
      .catch(() => undefined);
  }, [done, ex]);

  if (loading) {
    return (
      <Screen header="Exercise">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  if (error || !ex) {
    return (
      <Screen header="Exercise">
        <EmptyState title="Exercise not found" description={error?.message} />
      </Screen>
    );
  }
  if (ex.kind === 'journaling') return <Redirect href="/journal" />;

  if (done) {
    return (
      <Screen header={ex.title}>
        <Animated.View entering={FadeIn.duration(400)} style={styles.done}>
          <IconCircle icon="check" size={64} bg={colors.successSoft} fg={colors.success} />
          <Text variant="title" align="center">
            Well done
          </Text>
          <Text color="textSecondary" align="center">
            You took {ex.durationMin} minutes for yourself. Notice how you feel now compared with when you started.
          </Text>
          <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg }}>
            <Button title="Log how I feel now" icon="activity" onPress={() => router.replace('/mood')} />
            <Button
              title="Repeat exercise"
              variant="outline"
              onPress={() => {
                setDone(false);
                setStep(0);
                setStarted(ex.kind === 'breathing');
              }}
            />
            <Button title="Back to Wellness" variant="ghost" onPress={() => router.dismissTo('/wellness')} />
          </View>
        </Animated.View>
      </Screen>
    );
  }

  const isBreathing = ex.kind === 'breathing' && ex.pattern;

  return (
    <Screen header={EXERCISE_KIND_LABEL[ex.kind]}>
      <View style={{ gap: spacing.sm }}>
        <Row gap={spacing.sm}>
          <Badge label={`${ex.durationMin} min`} icon="clock" tone="primary" />
          <Badge label={EXERCISE_KIND_LABEL[ex.kind]} icon={EXERCISE_KIND_ICON[ex.kind]} />
        </Row>
        <Text variant="display">{ex.title}</Text>
        <Text color="textSecondary">{ex.summary}</Text>
      </View>

      {isBreathing ? (
        <>
          <BreathingGuide
            pattern={ex.pattern!}
            totalCycles={Math.max(3, Math.round((ex.durationMin * 60) / ex.pattern!.reduce((a, b) => a + b, 0)))}
            onComplete={() => setDone(true)}
          />
          <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
            <Text variant="label">How to do it</Text>
            {ex.steps.map((s, i) => (
              <Row key={i} gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
                <Text variant="caption" color="textMuted" style={{ width: 16 }}>
                  {i + 1}.
                </Text>
                <Text variant="secondary" color="textSecondary" style={{ flex: 1 }}>
                  {s}
                </Text>
              </Row>
            ))}
          </Card>
        </>
      ) : !started ? (
        <>
          <Card style={{ gap: spacing.md }}>
            <Text variant="subheading">What you'll do</Text>
            {ex.steps.map((s, i) => (
              <Row key={i} gap={spacing.md} style={{ alignItems: 'flex-start' }}>
                <View style={styles.num}>
                  <Text variant="caption" color="primary" style={{ fontFamily: 'Inter_600SemiBold' }}>
                    {i + 1}
                  </Text>
                </View>
                <Text variant="secondary" color="textSecondary" style={{ flex: 1 }}>
                  {s}
                </Text>
              </Row>
            ))}
          </Card>
          <Button title="Begin" icon="play" onPress={() => setStarted(true)} />
        </>
      ) : (
        <>
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" color="textSecondary">
              Step {step + 1} of {ex.steps.length}
            </Text>
            <ProgressBar value={(step + 1) / ex.steps.length} />
          </View>
          <Animated.View key={step} entering={FadeInRight.duration(260)} style={styles.stepCard}>
            <Icon name={EXERCISE_KIND_ICON[ex.kind]} size={22} color={colors.primary} />
            <Text variant="title" style={{ lineHeight: 32 }} accessibilityLiveRegion="polite">
              {ex.steps[step]}
            </Text>
            <Text variant="caption" color="textMuted">
              Take your time. Move on when you're ready.
            </Text>
          </Animated.View>
          <Row>
            <View style={{ flex: 1 }}>
              <Button title="Back" variant="outline" disabled={step === 0} onPress={() => setStep(step - 1)} />
            </View>
            <View style={{ flex: 1 }}>
              {step < ex.steps.length - 1 ? <Button title="Next" iconRight="arrow-right" onPress={() => setStep(step + 1)} /> : <Button title="Finish" icon="check" onPress={() => setDone(true)} />}
            </View>
          </Row>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  done: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.huge },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepCard: {
    minHeight: 240,
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xxl,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
