import { router } from 'expo-router';
import { View } from 'react-native';

import { UniversityBadge } from '@/components/brand/UniversityBadge';
import { BarChart } from '@/components/charts/BarChart';
import { Card, DemoBadge, ErrorState, InfoNote, ListGroup, ListItem, MetricGrid, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { formatLongDate } from '@/lib/dates';
import { api } from '@/services/api';
import { spacing } from '@/theme';

export default function AdminDashboard() {
  const stats = useQuery('adminStats', () => api.admin.stats(), { staleMs: 30_000 });
  const s = stats.data;

  return (
    <Screen onRefresh={stats.refetch} refreshing={stats.refreshing}>
      <UniversityBadge subtitle="Administration" />
      <View>
        <Text variant="display" accessibilityRole="header">
          Dashboard
        </Text>
        <Text variant="secondary" color="textSecondary">
          {formatLongDate()}
        </Text>
      </View>
      <DemoBadge />
      {stats.loading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : stats.error || !s ? (
        <ErrorState message={stats.error?.message ?? 'Unable to load statistics.'} onRetry={stats.refetch} />
      ) : (
        <>
          <MetricGrid
            items={[
              { label: 'Total Students', value: s.totalStudents, icon: 'users' },
              { label: 'Active Students', value: s.activeStudents, icon: 'user-check', tone: 'success', hint: 'Last 30 days' },
              { label: 'Counselling Requests', value: s.counsellingRequests, icon: 'inbox', tone: 'info' },
              { label: 'Pending Requests', value: s.pendingRequests, icon: 'clock', tone: s.pendingRequests ? 'warning' : 'neutral' },
              { label: 'Completed Sessions', value: s.completedSessions, icon: 'check-circle', tone: 'success' },
              { label: 'Wellness Check-ins', value: s.wellnessCheckins, icon: 'activity' },
              { label: 'Resource Usage', value: s.resourceViews.toLocaleString(), icon: 'book-open', hint: 'Total views' },
              { label: 'Counsellors', value: s.totalCounsellors, icon: 'briefcase', tone: 'info' },
            ]}
          />

          <Card style={{ gap: spacing.md }}>
            <View>
              <Text variant="subheading">Wellbeing activity</Text>
              <Text variant="caption" color="textMuted">
                Check-ins and mood entries per day, last 7 days
              </Text>
            </View>
            <BarChart
              data={s.weeklyCheckins}
              accessibilityLabel={`Wellbeing activity per day: ${s.weeklyCheckins.map((d) => `${d.label} ${d.value}`).join(', ')}`}
            />
          </Card>

          <Section title="Quick actions">
            <ListGroup>
              <ListItem icon="inbox" title="Review pending requests" value={String(s.pendingRequests)} onPress={() => router.push('/admin/counselling')} />
              <ListItem icon="plus-square" title="Create a resource" onPress={() => router.push('/admin/resource/new')} />
              <ListItem icon="phone-call" title="Emergency contacts" onPress={() => router.push('/admin/contacts')} />
              <ListItem icon="list" title="Audit log" onPress={() => router.push('/admin/audit-log')} last />
            </ListGroup>
          </Section>

          <InfoNote icon="shield" tone="primary">
            Administrators see aggregated statistics only. Private AI conversations, journals and mood notes are not accessible from this dashboard.
          </InfoNote>
        </>
      )}
    </Screen>
  );
}

