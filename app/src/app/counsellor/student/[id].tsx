import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AppointmentStatusBadge } from '@/components/counselling/StatusBadge';
import { RequestCard } from '@/components/counselling/RequestCard';
import { Avatar, Badge, Card, EmptyState, InfoNote, ListGroup, ListItem, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { BAND_COPY, CHECKIN_TYPE_LABEL } from '@/data/checkins';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatDateTime, formatRelativeDay } from '@/lib/dates';
import { api } from '@/services/api';
import { spacing } from '@/theme';

const BAND_TONE = { steady: 'success', moderate: 'warning', attention: 'danger' } as const;

export default function CounsellorStudent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const student = useQuery(`counsellorStudent:${id}`, () => api.counsellor.getStudent(id));
  const requests = useQuery('counsellorRequests', () => api.counsellor.listRequests());
  const appts = useQuery('counsellorAppointments', () => api.counsellor.listAppointments());
  const tasks = useQuery('counsellorTasks', () => api.counsellor.listTasks());

  if (student.loading) {
    return (
      <Screen header="Student">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  const s = student.data;
  if (!s) {
    return (
      <Screen header="Student">
        <EmptyState icon="lock" title="Not authorised" description={student.error?.message} />
      </Screen>
    );
  }

  const myReqs = (requests.data ?? []).filter((r) => r.studentId === id);
  const myAppts = (appts.data ?? []).filter((a) => a.studentId === id).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const myTasks = (tasks.data ?? []).filter((t) => t.studentId === id);

  return (
    <Screen header="Student" onRefresh={student.refetch} refreshing={student.refreshing}>
      <Card>
        <Row>
          <Avatar name={s.studentName} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading">{s.studentName}</Text>
            <Text variant="secondary" color="textSecondary">
              {s.studentEmail}
            </Text>
            <Text variant="caption" color="textMuted">
              {[s.studentNumber, s.programme].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Row>
      </Card>

      <Section title="Shared check-in summaries">
        {s.sharedCheckins.length ? (
          <ListGroup>
            {s.sharedCheckins.map((c, i) => (
              <ListItem
                key={c.id}
                title={CHECKIN_TYPE_LABEL[c.type]}
                subtitle={formatRelativeDay(c.createdAt)}
                right={<Badge label={BAND_COPY[c.band].label} tone={BAND_TONE[c.band]} />}
                last={i === s.sharedCheckins.length - 1}
              />
            ))}
          </ListGroup>
        ) : (
          <InfoNote icon="eye-off">This student has not chosen to share check-in summaries. Mood notes, journal entries and AI conversations are never shared.</InfoNote>
        )}
      </Section>

      <Section title="Requests">
        {myReqs.map((r) => (
          <RequestCard key={r.id} request={r} onPress={() => router.push(`/counsellor/request/${r.id}`)} />
        ))}
      </Section>

      <Section title="Sessions">
        {!myAppts.length ? (
          <Text variant="secondary" color="textSecondary">
            No sessions yet.
          </Text>
        ) : (
          <ListGroup>
            {myAppts.map((a, i) => (
              <ListItem key={a.id} title={formatDateTime(a.startsAt)} subtitle={`${a.durationMin} min`} right={<AppointmentStatusBadge status={a.status} />} last={i === myAppts.length - 1} />
            ))}
          </ListGroup>
        )}
      </Section>

      <Section title="Follow-up tasks">
        {!myTasks.length ? (
          <Text variant="secondary" color="textSecondary">
            No tasks for this student.
          </Text>
        ) : (
          <ListGroup>
            {myTasks.map((t, i) => (
              <ListItem
                key={t.id}
                icon={t.done ? 'check-square' : 'square'}
                title={t.title}
                subtitle={`Due ${formatRelativeDay(t.dueAt)}`}
                onPress={async () => {
                  await api.counsellor.toggleTask(t.id);
                  invalidate('counsellorTasks', 'counsellorDashboard');
                }}
                right={<View />}
                last={i === myTasks.length - 1}
              />
            ))}
          </ListGroup>
        )}
      </Section>
    </Screen>
  );
}
