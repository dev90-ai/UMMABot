import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { UniversityBadge } from '@/components/brand/UniversityBadge';
import { BarChart, HBarChart } from '@/components/charts/BarChart';
import { RequestCard } from '@/components/counselling/RequestCard';
import { Card, DemoBadge, EmptyState, ErrorState, Icon, IconButton, ListGroup, ListItem, MetricGrid, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL } from '@/data/labels';
import { useNotifications } from '@/hooks/queries';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatLongDate, formatRelativeDay, formatShortDate, formatTime, greeting } from '@/lib/dates';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';

export default function CounsellorDashboard() {
  const profile = useProfile();
  const dash = useQuery('counsellorDashboard', () => api.counsellor.dashboard(), { staleMs: 15_000 });
  const stats = useQuery('counsellorStats', () => api.counsellor.stats(), { staleMs: 60_000 });
  const queue = useQuery('moderationQueue', () => api.peer.moderationQueue(), { staleMs: 30_000 });
  const notifications = useNotifications();
  const unread = notifications.data?.some((n) => !n.read);
  const d = dash.data;

  const toggleTask = async (id: string) => {
    await api.counsellor.toggleTask(id);
    invalidate('counsellorDashboard', 'counsellorTasks');
  };

  return (
    <Screen onRefresh={dash.refetch} refreshing={dash.refreshing}>
      <UniversityBadge subtitle="Counselling Services" />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text variant="secondary" color="textSecondary">
            {formatLongDate()}
          </Text>
          <Text variant="display" accessibilityRole="header">
            {greeting()}, {profile.fullName.replace(/^Dr\.?\s+/, 'Dr ').split(' ').slice(0, 2).join(' ')}
          </Text>
        </View>
        <IconButton icon="bell" label="Notifications" badge={unread} onPress={() => router.push('/counsellor/notifications')} />
      </Row>
      <DemoBadge />

      {dash.loading ? (
        <SkeletonCard lines={4} />
      ) : dash.error || !d ? (
        <ErrorState message={dash.error?.message ?? 'Unable to load dashboard.'} onRetry={dash.refetch} />
      ) : (
        <>
          <MetricGrid
            items={[
              { label: 'Pending requests', value: d.pendingRequests, icon: 'inbox', tone: d.pendingRequests ? 'warning' : 'neutral' },
              { label: 'Upcoming appointments', value: d.upcoming.length, icon: 'calendar' },
              { label: 'Assigned students', value: d.assignedStudents, icon: 'users', tone: 'info' },
              { label: 'Sessions this month', value: d.completedThisMonth, icon: 'check-circle', tone: 'success' },
            ]}
          />

          <Section title="Upcoming appointments" action="View all" onAction={() => router.push('/counsellor/appointments')}>
            {!d.upcoming.length ? (
              <Card tone="muted" elevated={false}>
                <Text variant="secondary" color="textSecondary">
                  No upcoming appointments.
                </Text>
              </Card>
            ) : (
              <View style={styles.list}>
                {d.upcoming.map((a, i) => (
                  <Pressable
                    key={a.id}
                    onPress={() => router.push(`/counsellor/request/${a.requestId}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.studentName}, ${formatShortDate(a.startsAt)} at ${formatTime(a.startsAt)}`}
                    style={({ pressed }) => [styles.row, i < d.upcoming.length - 1 && styles.border, pressed && { backgroundColor: colors.surfaceMuted }]}
                  >
                    <View style={styles.time}>
                      <Text variant="label" color="primary">
                        {formatTime(a.startsAt)}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {formatRelativeDay(a.startsAt)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyMedium">{a.studentName}</Text>
                      <Text variant="caption" color="textMuted">
                        {a.durationMin} min · {MODE_LABEL[a.mode]}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={18} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            )}
          </Section>

          {queue.data?.length ? (
            <ListGroup>
              <ListItem
                icon="shield"
                title="Peer support moderation"
                subtitle={`${queue.data.length} item${queue.data.length === 1 ? '' : 's'} awaiting review`}
                onPress={() => router.push('/counsellor/moderation')}
                last
              />
            </ListGroup>
          ) : null}

          <Section title="Follow-up tasks">
            {!d.tasks.length ? (
              <EmptyState icon="check-square" title="No open tasks" />
            ) : (
              <View style={styles.list}>
                {d.tasks.map((t, i) => {
                  const overdue = new Date(t.dueAt).getTime() < Date.now();
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => void toggleTask(t.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: t.done }}
                      accessibilityLabel={`${t.title}, ${t.studentName}`}
                      style={[styles.row, i < d.tasks.length - 1 && styles.border]}
                    >
                      <View style={[styles.box, t.done && styles.boxOn]}>{t.done ? <Icon name="check" size={13} color={colors.textInverse} /> : null}</View>
                      <View style={{ flex: 1 }}>
                        <Text variant="secondary">{t.title}</Text>
                        <Text variant="caption" color={overdue ? 'danger' : 'textMuted'}>
                          {t.studentName} · Due {formatRelativeDay(t.dueAt)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Section>

          {stats.data ? (
            <Section title="Your statistics" action="Moderation" onAction={() => router.push('/counsellor/moderation')}>
              <MetricGrid
                items={[
                  { label: 'Upcoming this week', value: stats.data.upcomingThisWeek, icon: 'calendar' },
                  { label: 'Completed (30 days)', value: stats.data.completedLast30, icon: 'check-circle', tone: 'success' },
                  { label: 'Cancelled (30 days)', value: stats.data.cancelledLast30, icon: 'x-circle', tone: stats.data.cancelledLast30 ? 'warning' : 'neutral' },
                  { label: 'On waiting list', value: stats.data.waitlistCount, icon: 'clock', tone: stats.data.waitlistCount ? 'info' : 'neutral' },
                ]}
              />
              <Card style={{ gap: spacing.md }}>
                <Text variant="subheading">Sessions per week</Text>
                <BarChart
                  // Label every other week so dates don't collide on narrow phones.
                  data={stats.data.sessionsByWeek.map((w, i, all) => ({ ...w, label: i % 2 === (all.length - 1) % 2 ? w.label : '' }))}
                  accessibilityLabel="Completed and scheduled sessions per week"
                />
              </Card>
              {stats.data.reasons.length ? (
                <Card style={{ gap: spacing.md }}>
                  <Text variant="subheading">Reasons for booking (90 days)</Text>
                  <HBarChart data={stats.data.reasons} color={colors.brandGreen} accessibilityLabel="Booking reasons" />
                </Card>
              ) : (
                <Text variant="caption" color="textMuted">
                  Reasons are shown once there are at least {stats.data.minimumGroupSize} bookings, to protect student privacy.
                </Text>
              )}
            </Section>
          ) : null}

          <Section title="Recent support activity" action="All requests" onAction={() => router.push('/counsellor/requests')}>
            {!d.recentRequests.length ? (
              <EmptyState icon="inbox" title="No recent requests" />
            ) : (
              d.recentRequests.map((r) => <RequestCard key={r.id} request={r} onPress={() => router.push(`/counsellor/request/${r.id}`)} />)
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  border: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  time: { width: 72 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
