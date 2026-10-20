import { View } from 'react-native';

import { BarChart, HBarChart } from '@/components/charts/BarChart';
import { Card, ErrorState, InfoNote, ListGroup, ListItem, MetricGrid, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

export default function AdminAnalytics() {
  const stats = useQuery('adminStats', () => api.admin.stats(), { staleMs: 30_000 });
  const s = stats.data;

  return (
    <Screen title="Analytics" subtitle="Aggregated, de-identified insights" onRefresh={stats.refetch} refreshing={stats.refreshing}>
      <InfoNote icon="shield" tone="primary">
        All figures are aggregated. Groups smaller than {s?.minimumGroupSize ?? 5} are suppressed so individual students cannot be identified.
      </InfoNote>

      {stats.loading ? (
        <SkeletonCard lines={6} />
      ) : stats.error || !s ? (
        <ErrorState message={stats.error?.message ?? 'Unable to load analytics.'} onRetry={stats.refetch} />
      ) : (
        <>
          <MetricGrid
            items={[
              { label: 'Wellness check-ins', value: s.wellnessCheckins, icon: 'activity' },
              { label: 'AI conversations', value: s.aiConversations, icon: 'message-circle', tone: 'info' },
              { label: 'Counselling requests', value: s.counsellingRequests, icon: 'inbox' },
              { label: 'Crisis support shown', value: s.crisisEscalations, icon: 'life-buoy', tone: 'danger', hint: 'Count only' },
            ]}
          />

          <Card style={{ gap: spacing.md }}>
            <View>
              <Text variant="subheading">Daily wellbeing activity</Text>
              <Text variant="caption" color="textMuted">
                Check-ins and mood entries, last 7 days
              </Text>
            </View>
            <BarChart data={s.weeklyCheckins} accessibilityLabel={`Daily wellbeing activity: ${s.weeklyCheckins.map((d) => `${d.label} ${d.value}`).join(', ')}`} />
          </Card>

          <Card style={{ gap: spacing.lg }}>
            <View>
              <Text variant="subheading">Counselling requests by reason</Text>
              <Text variant="caption" color="textMuted">
                All time
              </Text>
            </View>
            <HBarChart data={s.requestsByReason} accessibilityLabel={`Requests by reason: ${s.requestsByReason.map((d) => `${d.label} ${d.value}`).join(', ')}`} />
          </Card>

          <Card style={{ gap: spacing.lg }}>
            <View>
              <Text variant="subheading">General wellbeing trend</Text>
              <Text variant="caption" color="textMuted">
                Distribution of mood entries, last 30 days
              </Text>
            </View>
            {s.moodDistribution.length ? (
              <HBarChart
                data={s.moodDistribution}
                color={colors.accent}
                accessibilityLabel={`Mood distribution: ${s.moodDistribution.map((d) => `${d.label} ${d.value}`).join(', ')}`}
              />
            ) : (
              <Text variant="secondary" color="textMuted">
                Not enough data to display without risking identification.
              </Text>
            )}
          </Card>

          <Section title="Most viewed resources">
            <ListGroup>
              {s.topResources.map((r, i) => (
                <ListItem key={r.id} icon="file-text" title={r.title} value={r.views.toLocaleString()} last={i === s.topResources.length - 1} />
              ))}
            </ListGroup>
          </Section>
        </>
      )}
    </Screen>
  );
}

