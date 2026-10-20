import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, EmptyState, Icon, IconButton, Input, ProgressBar, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { useGoalCheckins, useGoals } from '@/hooks/queries';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { addDays, startOfDay, toLocalDateString, weekdayShort } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';

const SUGGESTIONS = ['Walk for 20 minutes', 'Sleep before midnight', 'Eat breakfast', 'Study in focused blocks', 'Call a friend or family member', 'Screens off by 11 pm'];

/** Personal wellbeing goals with a simple weekly tick-off grid. */
export default function Goals() {
  const goals = useGoals();
  const checkins = useGoalCheckins(14);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState(5);

  // Current week, Monday → Sunday.
  const week = useMemo(() => {
    const today = startOfDay();
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, []);
  const todayIso = toLocalDateString(new Date());
  const done = useMemo(() => new Set((checkins.data ?? []).map((c) => `${c.goalId}|${c.day}`)), [checkins.data]);

  const toggle = async (goalId: string, day: string) => {
    if (day > todayIso) return toast.info('You can only tick off today or earlier days.');
    void Haptics.selectionAsync().catch(() => undefined);
    try {
      await api.wellness.toggleGoalDay(goalId, day);
      invalidate('goalCheckins');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  const save = useMutation(async () => {
    await api.wellness.saveGoal({ title, targetPerWeek: target });
    invalidate('goals');
    setAdding(false);
    setTitle('');
    toast.success('Goal added');
  });

  const archive = (id: string, name: string) =>
    Alert.alert('Remove goal?', name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await api.wellness.archiveGoal(id);
          invalidate('goals');
        },
      },
    ]);

  return (
    <Screen
      header="My goals"
      headerRight={<IconButton icon="plus" label="Add goal" onPress={() => setAdding(true)} />}
      onRefresh={() => {
        void goals.refetch();
        void checkins.refetch();
      }}
      refreshing={goals.refreshing}
    >
      <Text color="textSecondary">Small, regular habits make a big difference. Tick off each day you manage it — no pressure to be perfect.</Text>
      {goals.loading ? (
        <SkeletonCard lines={4} />
      ) : !goals.data?.length ? (
        <EmptyState icon="target" title="No goals yet" description="Set a small, realistic goal for your week." actionLabel="Add a goal" onAction={() => setAdding(true)} />
      ) : (
        goals.data.map((g) => {
          const count = week.filter((d) => done.has(`${g.id}|${toLocalDateString(d)}`)).length;
          const reached = count >= g.targetPerWeek;
          return (
            <Card key={g.id} style={{ gap: spacing.md }}>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subheading">{g.title}</Text>
                  <Text variant="caption" color={reached ? 'success' : 'textMuted'}>
                    {reached ? 'Weekly target reached — well done!' : `${count} of ${g.targetPerWeek} days this week`}
                  </Text>
                </View>
                <IconButton icon="trash-2" size={17} color={colors.textMuted} label={`Remove ${g.title}`} onPress={() => archive(g.id, g.title)} />
              </Row>
              <ProgressBar value={Math.min(1, count / g.targetPerWeek)} color={reached ? colors.success : colors.primary} />
              <View style={styles.week}>
                {week.map((d) => {
                  const iso = toLocalDateString(d);
                  const on = done.has(`${g.id}|${iso}`);
                  const future = iso > todayIso;
                  return (
                    <Pressable
                      key={iso}
                      onPress={() => void toggle(g.id, iso)}
                      disabled={future}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: future }}
                      accessibilityLabel={`${g.title}, ${weekdayShort(d)}`}
                      style={styles.dayCol}
                    >
                      <Text variant="caption" color={iso === todayIso ? 'primary' : 'textMuted'}>
                        {weekdayShort(d).slice(0, 2)}
                      </Text>
                      <View style={[styles.box, on && styles.boxOn, future && { opacity: 0.35 }]}>{on ? <Icon name="check" size={15} color={colors.textInverse} /> : null}</View>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          );
        })
      )}

      <ActionSheet visible={adding} onClose={() => setAdding(false)} title="New goal">
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Input label="Goal" placeholder="e.g. Walk for 20 minutes" value={title} onChangeText={setTitle} maxLength={80} error={save.error?.fieldErrors?.title} />
          <Row gap={spacing.xs} style={{ flexWrap: 'wrap' }}>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} onPress={() => setTitle(s)} style={styles.suggest} accessibilityRole="button">
                <Text variant="caption" color="primary">
                  {s}
                </Text>
              </Pressable>
            ))}
          </Row>
          <Text variant="label" color="textSecondary">
            Days per week: {target}
          </Text>
          <Row gap={spacing.xs}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <Pressable key={n} onPress={() => setTarget(n)} accessibilityRole="radio" accessibilityState={{ selected: target === n }} style={[styles.num, target === n && styles.boxOn]}>
                <Text variant="label" color={target === n ? 'textInverse' : 'text'}>
                  {n}
                </Text>
              </Pressable>
            ))}
          </Row>
          <Button title="Add goal" onPress={() => save.mutate()} loading={save.loading} disabled={title.trim().length < 2} />
        </View>
      </ActionSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 4, minWidth: 36 },
  box: { width: 32, height: 32, borderRadius: radius.sm + 2, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  suggest: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  num: { flex: 1, height: 38, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
