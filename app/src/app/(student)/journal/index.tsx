import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, EmptyState, IconButton, InfoNote, Screen, SkeletonCard, Text } from '@/components/ui';
import { SEED_EXERCISES } from '@/data/exercises';
import { useJournal } from '@/hooks/queries';
import { formatRelativeDay } from '@/lib/dates';
import { spacing } from '@/theme';

const PROMPTS = SEED_EXERCISES.find((e) => e.id === 'ex-journal')!.steps;

export default function Journal() {
  const journal = useJournal();
  return (
    <Screen
      header="Journal"
      headerRight={<IconButton icon="plus" label="New entry" onPress={() => router.push('/journal/new')} />}
      onRefresh={journal.refetch}
      refreshing={journal.refreshing}
    >
      <InfoNote icon="lock" tone="primary">
        Your journal is private. Counsellors and administrators cannot see it.
      </InfoNote>

      <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
        <Text variant="label">Need a starting point?</Text>
        {PROMPTS.map((p) => (
          <Text key={p} variant="secondary" color="textSecondary">
            • {p}
          </Text>
        ))}
        <Button title="Write an entry" icon="edit-3" size="sm" fullWidth={false} onPress={() => router.push('/journal/new')} style={{ marginTop: spacing.xs }} />
      </Card>

      {journal.loading ? (
        <SkeletonCard />
      ) : !journal.data?.length ? (
        <EmptyState icon="edit-3" title="No entries yet" description="Your reflections will appear here." />
      ) : (
        <View style={{ gap: spacing.md }}>
          {journal.data.map((j) => (
            <Card key={j.id} onPress={() => router.push(`/journal/${j.id}`)} accessibilityLabel={j.title} style={{ gap: spacing.xs }}>
              <Text variant="caption" color="textMuted">
                {formatRelativeDay(j.createdAt)}
              </Text>
              <Text variant="subheading">{j.title}</Text>
              <Text variant="secondary" color="textSecondary" numberOfLines={2}>
                {j.body}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
