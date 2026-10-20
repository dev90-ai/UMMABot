import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, View } from 'react-native';

import { Badge, Button, Card, IconCircle, ProgressBar, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { CHALLENGES, type ChallengeDefinition } from '@/data/wellbeingExtras';
import { useActivities, useEnrollments, useMoods } from '@/hooks/queries';
import { invalidate } from '@/hooks/useQuery';
import { DAY } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

const ACTION: Record<string, { label: string; go: () => void }> = {
  'breathe-7': { label: 'Breathe now', go: () => router.push('/exercise/ex-breathing-box') },
  'mood-7': { label: 'Check in', go: () => router.push('/mood') },
  'focus-10': { label: 'Start focus', go: () => router.push('/focus') },
  'journal-5': { label: 'Write', go: () => router.push('/journal/new') },
  'mindful-5': { label: 'Begin', go: () => router.push('/exercise/ex-mindful-pause') },
};

/** Gentle, time-boxed wellness challenges. Progress comes from what the student actually does. */
export default function Challenges() {
  const enrollments = useEnrollments();
  const activities = useActivities(30);
  const moods = useMoods(30);

  const state = useMemo(() => {
    const byId = new Map((enrollments.data ?? []).map((e) => [e.challengeId, e.startedAt]));
    return CHALLENGES.map((c) => {
      const since = byId.get(c.id);
      if (!since) return { c, joined: false as const };
      const ends = new Date(new Date(since).getTime() + c.days * DAY);
      const value = Math.min(c.target, c.progress({ activities: activities.data ?? [], moods: moods.data ?? [], since }));
      const daysLeft = Math.max(0, Math.ceil((ends.getTime() - Date.now()) / DAY));
      return { c, joined: true as const, value, daysLeft, done: value >= c.target, expired: daysLeft === 0 && value < c.target };
    });
  }, [enrollments.data, activities.data, moods.data]);

  const join = async (c: ChallengeDefinition) => {
    try {
      await api.wellness.joinChallenge(c.id);
      invalidate('enrollments');
      toast.success(`Challenge started: ${c.title}`);
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };
  const leave = (c: ChallengeDefinition) =>
    Alert.alert('Leave challenge?', 'Your progress on this challenge will be reset.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          await api.wellness.leaveChallenge(c.id);
          invalidate('enrollments');
        },
      },
    ]);

  return (
    <Screen header="Wellness challenges" onRefresh={() => void enrollments.refetch()} refreshing={enrollments.refreshing}>
      <Text color="textSecondary">Short challenges to build healthy habits. Join one at a time or a few — they are just for you.</Text>
      {enrollments.loading ? (
        <SkeletonCard lines={4} />
      ) : (
        state.map((s) => (
          <Card key={s.c.id} style={{ gap: spacing.md }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <IconCircle icon={s.c.icon} size={38} bg={s.joined && s.done ? colors.successSoft : colors.primarySoft} fg={s.joined && s.done ? colors.success : colors.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subheading">{s.c.title}</Text>
                <Text variant="caption" color="textSecondary">
                  {s.c.description}
                </Text>
              </View>
              {s.joined ? <Badge label={s.done ? 'Completed' : s.expired ? 'Ended' : `${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left`} tone={s.done ? 'success' : s.expired ? 'neutral' : 'primary'} /> : null}
            </Row>
            {s.joined ? (
              <>
                <ProgressBar value={s.value / s.c.target} color={s.done ? colors.success : colors.primary} />
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="caption" color="textMuted">
                    {s.value} of {s.c.target} {s.c.unit}
                  </Text>
                  <Text variant="caption" color="primary" onPress={() => leave(s.c)}>
                    {s.done || s.expired ? 'Remove' : 'Leave'}
                  </Text>
                </Row>
                {!s.done && !s.expired ? <Button title={ACTION[s.c.id]?.label ?? 'Continue'} size="sm" variant="secondary" onPress={ACTION[s.c.id]?.go} /> : null}
                {s.done || s.expired ? <Button title="Start again" size="sm" variant="outline" onPress={() => void join(s.c)} /> : null}
              </>
            ) : (
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="caption" color="textMuted">
                  {s.c.days} days · {s.c.target} {s.c.unit}
                </Text>
                <Button title="Join" size="sm" fullWidth={false} onPress={() => void join(s.c)} />
              </Row>
            )}
          </Card>
        ))
      )}
      <Text variant="caption" color="textMuted" align="center">
        Progress updates automatically as you complete activities.
      </Text>
    </Screen>
  );
}
