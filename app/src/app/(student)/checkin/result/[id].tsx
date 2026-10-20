import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, Card, EmptyState, Icon, IconCircle, InfoNote, ListGroup, ListItem, ProgressBar, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { BAND_COPY, getCheckin } from '@/data/checkins';
import { EXERCISE_KIND_ICON } from '@/data/exercises';
import { useCheckins, useExercises, useResources } from '@/hooks/queries';
import { formatDateTime } from '@/lib/dates';
import { colors, spacing } from '@/theme';

const BAND_TONE = { steady: 'success', moderate: 'warning', attention: 'danger' } as const;
const BAND_COLOR = { steady: colors.success, moderate: colors.warning, attention: colors.danger } as const;

export default function CheckinResult() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const checkins = useCheckins();
  const exercises = useExercises();
  const resources = useResources();
  const result = checkins.data?.find((c) => c.id === id);
  const def = result ? getCheckin(result.type) : undefined;

  if (checkins.loading) {
    return (
      <Screen header="Your summary">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  if (!result || !def) {
    return (
      <Screen header="Your summary">
        <EmptyState title="Result not found" />
      </Screen>
    );
  }

  const copy = BAND_COPY[result.band];
  const recExercises = def.recommendedExerciseIds.map((x) => exercises.data?.find((e) => e.id === x)).filter(Boolean);
  const recResources = def.recommendedResourceIds.map((x) => resources.data?.find((r) => r.id === x)).filter(Boolean);
  const hardest = def.questions
    .map((q) => ({ q, v: result.answers[q.id] ?? 0 }))
    .filter((x) => x.v >= 2)
    .slice(0, 3);

  return (
    <Screen header="Your summary" onBack={() => router.dismissTo('/wellness')}>
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="overline" color="textMuted">
            {def.title}
          </Text>
          <Badge label={copy.label} tone={BAND_TONE[result.band]} />
        </Row>
        <Text variant="title">Summary</Text>
        <View style={{ gap: spacing.xs }}>
          <ProgressBar value={result.score / 100} color={BAND_COLOR[result.band]} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="caption" color="textMuted">
              Managing well
            </Text>
            <Text variant="caption" color="textMuted">
              Significant difficulty
            </Text>
          </Row>
        </View>
        <Text variant="caption" color="textMuted">
          Completed {formatDateTime(result.createdAt)}
        </Text>
      </Card>

      <Section title="What this may mean">
        <Text color="textSecondary">{copy.summary}</Text>
        {hardest.length ? (
          <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
            <Text variant="label">Areas you found most difficult</Text>
            {hardest.map(({ q }) => (
              <Row key={q.id} gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
                <Icon name="circle" size={8} color={colors.textMuted} style={{ marginTop: 7 }} />
                <Text variant="secondary" color="textSecondary" style={{ flex: 1 }}>
                  {q.text}
                </Text>
              </Row>
            ))}
          </Card>
        ) : null}
        <InfoNote icon="info">This summary reflects your answers only. It is not a diagnosis of any condition.</InfoNote>
      </Section>

      {recExercises.length ? (
        <Section title="Recommended exercises">
          <ListGroup>
            {recExercises.map((e, i) => (
              <ListItem
                key={e!.id}
                icon={EXERCISE_KIND_ICON[e!.kind]}
                iconColor={colors.primary}
                title={e!.title}
                subtitle={`${e!.durationMin} min · ${e!.summary}`}
                onPress={() => router.push(e!.kind === 'journaling' ? '/journal' : `/exercise/${e!.id}`)}
                last={i === recExercises.length - 1}
              />
            ))}
          </ListGroup>
        </Section>
      ) : null}

      {recResources.length ? (
        <Section title="Recommended resources">
          <ListGroup>
            {recResources.map((r, i) => (
              <ListItem
                key={r!.id}
                icon="file-text"
                title={r!.title}
                subtitle={`${r!.readMinutes} min read`}
                onPress={() => router.push(`/resource/${r!.id}`)}
                last={i === recResources.length - 1}
              />
            ))}
          </ListGroup>
        </Section>
      ) : null}

      <Card tone={result.band === 'attention' ? 'warning' : 'default'} style={{ gap: spacing.md }}>
        <Row>
          <IconCircle icon="user-check" size={36} />
          <View style={{ flex: 1 }}>
            <Text variant="subheading">Talk to a counsellor</Text>
            <Text variant="caption" color="textSecondary">
              Free and confidential support from UMMA University counsellors.
            </Text>
          </View>
        </Row>
        <Button title="Book counselling" variant={result.band === 'attention' ? 'primary' : 'outline'} onPress={() => router.push('/counselling/request')} />
      </Card>
      <Button title="Back to Wellness" variant="ghost" onPress={() => router.dismissTo('/wellness')} />
    </Screen>
  );
}

