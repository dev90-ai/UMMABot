import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TrendChart, type TrendPoint } from '@/components/charts/TrendChart';
import { Badge, Button, Card, Icon, IconCircle, InfoNote, MetricGrid, Row, Screen, Section, Segmented, SkeletonCard, Text } from '@/components/ui';
import { BAND_COPY, CHECKINS } from '@/data/checkins';
import { EXERCISE_KIND_ICON, EXERCISE_KIND_LABEL } from '@/data/exercises';
import { MOOD_LABEL } from '@/data/labels';
import { summarize } from '@/features/wellbeing';
import { useActivities, useCheckins, useExams, useExercises, useGoalCheckins, useGoals, useMoods } from '@/hooks/queries';
import { addDays, countdown, formatRelativeDay, formatShortDate, monthShort, startOfDay, toLocalDateString, weekdayShort } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';
import type { MoodEntry, MoodLevel } from '@/types/domain';

function buildTrend(moods: MoodEntry[], days: number): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = startOfDay(addDays(new Date(), -i));
    const next = addDays(day, 1).toISOString();
    const entries = moods.filter((m) => m.createdAt >= day.toISOString() && m.createdAt < next);
    const value = entries.length ? entries.reduce((s, m) => s + m.mood, 0) / entries.length : null;
    points.push({
      label: days <= 7 ? weekdayShort(day) : `${day.getDate()} ${monthShort(day)}`,
      detail: formatShortDate(day),
      value,
    });
  }
  return points;
}

const BAND_TONE = { steady: 'success', moderate: 'warning', attention: 'danger' } as const;

export default function Wellness() {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const moods = useMoods(30);
  const checkins = useCheckins();
  const exercises = useExercises();
  const activities = useActivities(7);
  const goals = useGoals();
  const goalCheckins = useGoalCheckins(7);
  const exams = useExams();

  const week = useMemo(() => {
    const acts = activities.data ?? [];
    const monday = toLocalDateString(addDays(startOfDay(), -((new Date().getDay() + 6) % 7)));
    const ticks = (goalCheckins.data ?? []).filter((c) => c.day >= monday);
    const onTrack = (goals.data ?? []).filter((g) => ticks.filter((t) => t.goalId === g.id).length >= g.targetPerWeek).length;
    const nextExam = (exams.data ?? []).find((e) => !countdown(e.examAt).past);
    return {
      activities: acts.filter((a) => a.kind !== 'checkin').length,
      focusMin: acts.filter((a) => a.kind === 'focus').reduce((sum, a) => sum + a.durationMin, 0),
      goals: `${onTrack}/${goals.data?.length ?? 0}`,
      nextExam: nextExam ? countdown(nextExam.examAt).label : '—',
    };
  }, [activities.data, goals.data, goalCheckins.data, exams.data]);
  const days = range === 'week' ? 7 : 30;

  const summary = useMemo(() => summarize(moods.data ?? [], days, checkins.data ?? []), [moods.data, days, checkins.data]);
  const trend = useMemo(() => buildTrend(moods.data ?? [], days), [moods.data, days]);
  const a11y = useMemo(() => {
    const logged = trend.filter((p) => p.value != null);
    return `Mood trend, ${range === 'week' ? 'last 7 days' : 'last 30 days'}. ${logged.length} days logged. ${logged
      .slice(-7)
      .map((p) => `${p.detail}: ${MOOD_LABEL[Math.round(p.value!) as MoodLevel]}`)
      .join('. ')}`;
  }, [trend, range]);

  const lastByType = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of checkins.data ?? []) if (!map[c.type]) map[c.type] = c.createdAt;
    return map;
  }, [checkins.data]);

  return (
    <Screen
      title="Wellness"
      subtitle="Track how you're doing and build healthy habits"
      onRefresh={() => {
        void moods.refetch();
        void checkins.refetch();
      }}
      refreshing={moods.refreshing}
    >
      <Section title="Wellbeing overview">
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: 'week', label: 'This week' },
            { value: 'month', label: 'This month' },
          ]}
        />
        {moods.loading ? (
          <SkeletonCard lines={5} />
        ) : (
          <Card style={{ gap: spacing.lg }}>
            <View style={styles.metrics}>
              {[
                { label: 'Mood', sub: 'Average', value: summary.moodLabel },
                { label: 'Stress', sub: 'Average', value: summary.stressLabel },
                { label: 'Sleep', sub: 'Quality', value: summary.sleepLabel },
              ].map((m) => (
                <View key={m.label} style={styles.metric}>
                  <Text variant="caption" color="textMuted">
                    {m.label} · {m.sub}
                  </Text>
                  <Text variant="subheading" numberOfLines={1} adjustsFontSizeToFit>
                    {m.value}
                  </Text>
                </View>
              ))}
            </View>
            <View>
              <Text variant="subheading">{range === 'week' ? 'Weekly trend' : 'Monthly trend'}</Text>
              <TrendChart points={trend} formatValue={(v) => MOOD_LABEL[Math.round(v) as MoodLevel]} accessibilityLabel={a11y} />
            </View>
            <Button title="Log how I feel" icon="plus" variant="secondary" onPress={() => router.push('/mood')} />
          </Card>
        )}
        <InfoNote icon="info">These indicators are for personal wellbeing tracking only. They are not a medical assessment or diagnosis.</InfoNote>
      </Section>

      <Section title="This week">
        <MetricGrid
          items={[
            { label: 'Activities done', value: week.activities, icon: 'check-circle', tone: 'success', hint: 'Last 7 days' },
            { label: 'Focus time', value: `${week.focusMin} min`, icon: 'clock', tone: 'info' },
            { label: 'Goals on track', value: week.goals, icon: 'target' },
            { label: 'Next exam', value: week.nextExam, icon: 'calendar', tone: 'warning' },
          ]}
        />
        <View style={styles.tools}>
          {[
            { icon: 'calendar', label: 'Exam mode', to: '/exam-mode' },
            { icon: 'clock', label: 'Focus timer', to: '/focus' },
            { icon: 'target', label: 'My goals', to: '/goals' },
            { icon: 'award', label: 'Challenges', to: '/challenges' },
            { icon: 'list', label: 'Mood history', to: '/mood-history' },
            { icon: 'edit-3', label: 'Journal', to: '/journal' },
          ].map((t) => (
            <Pressable
              key={t.to}
              onPress={() => router.push(t.to as never)}
              accessibilityRole="button"
              accessibilityLabel={t.label}
              style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <Icon name={t.icon} size={20} color={colors.primary} />
              <Text variant="label" numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="Wellness check-ins" action="History" onAction={() => router.push('/checkin')}>
        <View style={styles.grid}>
          {CHECKINS.map((c) => (
            <Pressable
              key={c.type}
              onPress={() => router.push(`/checkin/${c.type}`)}
              accessibilityRole="button"
              accessibilityLabel={`${c.title} check-in, about ${c.durationMin} minutes`}
              style={({ pressed }) => [styles.tile, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <IconCircle icon={c.icon} size={36} />
              <Text variant="label" numberOfLines={2}>
                {c.title}
              </Text>
              <Text variant="caption" color="textMuted">
                {lastByType[c.type] ? `Last: ${formatRelativeDay(lastByType[c.type])}` : `${c.durationMin} min`}
              </Text>
            </Pressable>
          ))}
        </View>
        {checkins.data?.[0] ? (
          <Card onPress={() => router.push(`/checkin/result/${checkins.data![0].id}`)} accessibilityLabel="Latest check-in result">
            <Row>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="caption" color="textMuted">
                  Latest result · {formatRelativeDay(checkins.data[0].createdAt)}
                </Text>
                <Text variant="bodyMedium">{CHECKINS.find((c) => c.type === checkins.data![0].type)?.title}</Text>
              </View>
              <Badge label={BAND_COPY[checkins.data[0].band].label} tone={BAND_TONE[checkins.data[0].band]} />
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </Row>
          </Card>
        ) : null}
      </Section>

      <Section title="Guided exercises">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.xl }} style={{ marginRight: -spacing.xl }}>
          {(exercises.data ?? []).filter((e) => e.kind !== 'journaling').map((e) => (
            <Pressable
              key={e.id}
              onPress={() => router.push(`/exercise/${e.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${e.title}, ${e.durationMin} minutes`}
              style={({ pressed }) => [styles.exercise, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.exerciseTop}>
                <Icon name={EXERCISE_KIND_ICON[e.kind]} size={18} color={colors.primary} />
                <Text variant="caption" color="textMuted">
                  {e.durationMin} min
                </Text>
              </View>
              <Text variant="overline" color="textMuted">
                {EXERCISE_KIND_LABEL[e.kind]}
              </Text>
              <Text variant="subheading" numberOfLines={2}>
                {e.title}
              </Text>
              <Text variant="caption" color="textSecondary" numberOfLines={3}>
                {e.summary}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </Section>

      <Card onPress={() => router.push('/journal')} accessibilityLabel="Private journal">
        <Row>
          <IconCircle icon="edit-3" bg={colors.accentSoft} fg={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text variant="subheading">Private journal</Text>
            <Text variant="caption" color="textSecondary">
              Write reflections only you can see.
            </Text>
          </View>
          <Icon name="chevron-right" size={18} color={colors.textMuted} />
        </Row>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tool: {
    width: '31.8%',
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metrics: { flexDirection: 'row', gap: spacing.sm },
  metric: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: '31.8%',
    minHeight: 128,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  exercise: {
    width: 200,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs + 2,
  },
  exerciseTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
});
