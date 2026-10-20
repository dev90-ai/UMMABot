import { router } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { Badge, Button, Card, EmptyState, ErrorState, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { EXERCISE_KIND_LABEL } from '@/data/exercises';
import { CATEGORY_LABEL } from '@/data/resources';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatRelativeDay } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

export default function AdminResources() {
  const [tab, setTab] = useState<'articles' | 'exercises'>('articles');
  const resources = useQuery('adminResources', () => api.admin.listResources());
  const exercises = useQuery('adminExercises', () => api.admin.listExercises());

  const toggleExercise = async (id: string, published: boolean) => {
    try {
      await api.admin.setExerciseStatus(id, published ? 'published' : 'draft');
      invalidate('adminExercises', 'exercises');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen
      title="Resources"
      subtitle="Articles, exercises and support information"
      onRefresh={() => {
        void resources.refetch();
        void exercises.refetch();
      }}
      refreshing={resources.refreshing}
    >
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'articles', label: 'Articles' },
          { value: 'exercises', label: 'Exercises' },
        ]}
      />
      {tab === 'articles' ? (
        <>
          <Button title="Create resource" icon="plus" onPress={() => router.push('/admin/resource/new')} />
          {resources.loading ? (
            <SkeletonCard />
          ) : resources.error ? (
            <ErrorState message={resources.error.message} onRetry={resources.refetch} />
          ) : !resources.data?.length ? (
            <EmptyState icon="book-open" title="No resources yet" />
          ) : (
            <View style={{ gap: spacing.sm }}>
              {resources.data.map((r) => (
                <Card key={r.id} onPress={() => router.push(`/admin/resource/${r.id}`)} accessibilityLabel={`Edit ${r.title}`} style={{ gap: 4 }} padding={spacing.md}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="overline" color="primary">
                      {CATEGORY_LABEL[r.category]}
                    </Text>
                    <Badge label={r.status === 'published' ? 'Published' : 'Draft'} tone={r.status === 'published' ? 'success' : 'neutral'} />
                  </Row>
                  <Text variant="bodyMedium">{r.title}</Text>
                  <Text variant="caption" color="textMuted">
                    {r.views.toLocaleString()} views · Updated {formatRelativeDay(r.updatedAt)}
                    {r.isDemo ? ' · Sample content' : ''}
                  </Text>
                </Card>
              ))}
            </View>
          )}
        </>
      ) : exercises.loading ? (
        <SkeletonCard />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {(exercises.data ?? []).map((e) => (
            <Card key={e.id} padding={spacing.md}>
              <Row>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="caption" color="textMuted">
                    {EXERCISE_KIND_LABEL[e.kind]} · {e.durationMin} min
                  </Text>
                  <Text variant="bodyMedium">{e.title}</Text>
                </View>
                <Switch
                  value={e.status === 'published'}
                  onValueChange={(v) => void toggleExercise(e.id, v)}
                  trackColor={{ true: colors.primaryMid, false: colors.borderStrong }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={`Publish ${e.title}`}
                />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
