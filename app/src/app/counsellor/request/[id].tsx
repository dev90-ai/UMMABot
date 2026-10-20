import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { AppointmentStatusBadge, RequestStatusBadge } from '@/components/counselling/StatusBadge';
import { ScheduleForm } from '@/components/counselling/ScheduleForm';
import { ActionSheet, Badge, Button, Card, EmptyState, Icon, InfoNote, Input, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL, REASON_LABEL, TIME_LABEL } from '@/data/labels';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { addDays, formatDate, formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { CounsellingStatus } from '@/types/domain';

const refreshAll = () => invalidate('counsellorRequest', 'counsellorRequests', 'counsellorDashboard', 'counsellorAppointments', 'counsellorStudents');

export default function CounsellorRequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const req = useQuery(`counsellorRequest:${id}`, () => api.counsellor.getRequest(id), { staleMs: 5000 });
  const appts = useQuery('counsellorAppointments', () => api.counsellor.listAppointments());
  const [scheduling, setScheduling] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');

  const accept = useMutation(async () => {
    await api.counsellor.acceptRequest(id);
    refreshAll();
    toast.success('Request accepted. You can now schedule an appointment.');
  });
  const schedule = useMutation(async (v: { startsAt: string; durationMin: number; mode: 'in_person' | 'video' | 'phone'; location: string }) => {
    await api.counsellor.scheduleAppointment({ requestId: id, ...v });
    refreshAll();
    setScheduling(false);
    toast.success('Appointment scheduled. The student has been notified.');
  });
  const setStatus = useMutation(async (status: CounsellingStatus) => {
    await api.counsellor.updateRequestStatus(id, status);
    refreshAll();
    toast.success('Request updated');
  });
  const addTask = useMutation(async () => {
    if (!req.data) return;
    await api.counsellor.addTask({ studentId: req.data.studentId, title: taskTitle, dueAt: addDays(new Date(), 2).toISOString() });
    invalidate('counsellorDashboard', 'counsellorTasks');
    setTaskOpen(false);
    setTaskTitle('');
    toast.success('Follow-up task added');
  });

  if (req.loading) {
    return (
      <Screen header="Request">
        <SkeletonCard lines={6} />
      </Screen>
    );
  }
  const r = req.data;
  if (!r) {
    return (
      <Screen header="Request">
        <EmptyState icon="lock" title="Request unavailable" description={req.error?.message} />
      </Screen>
    );
  }

  const inQueue = r.status === 'pending' && !r.counsellorId;
  const appt = (appts.data ?? []).filter((a) => a.requestId === r.id).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
  const open = r.status === 'assigned' || r.status === 'scheduled';

  return (
    <Screen header="Counselling request" onRefresh={req.refetch} refreshing={req.refreshing}>
      <Card style={{ gap: spacing.md }}>
        <Row gap={spacing.xs}>
          <RequestStatusBadge status={r.status} />
          {r.urgency === 'priority' ? <Badge label="Priority" tone="danger" icon="alert-circle" /> : null}
        </Row>
        <Text variant="title">{REASON_LABEL[r.reason]}</Text>
        <Row gap={spacing.sm}>
          <Icon name="user" size={16} color={colors.textSecondary} />
          <Text variant="bodyMedium">{r.studentName}</Text>
        </Row>
        {r.studentEmail ? (
          <Row gap={spacing.sm}>
            <Icon name="mail" size={16} color={colors.textSecondary} />
            <Text variant="secondary" color="textSecondary">
              {r.studentEmail}
            </Text>
          </Row>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        {[
          ['Preferred date', formatDate(r.preferredDate + 'T12:00:00')],
          ['Preferred time', TIME_LABEL[r.preferredTime]],
          ['Session type', MODE_LABEL[r.preferredMode]],
          ['Submitted', formatDateTime(r.createdAt)],
        ].map(([k, v]) => (
          <Row key={k} style={{ justifyContent: 'space-between' }}>
            <Text variant="secondary" color="textSecondary">
              {k}
            </Text>
            <Text variant="secondary">{v}</Text>
          </Row>
        ))}
        {r.details ? (
          <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
            <Text variant="label" color="textSecondary">
              Student's note
            </Text>
            <Text variant="secondary">{r.details}</Text>
          </View>
        ) : null}
      </Card>

      {inQueue ? (
        <>
          <InfoNote icon="eye-off">Full student details become visible after you accept this request. Accepting assigns it to you.</InfoNote>
          <Button title="Accept request" icon="check" onPress={() => accept.mutate()} loading={accept.loading} />
        </>
      ) : null}

      {appt ? (
        <Section title="Appointment">
          <Card tone={appt.status === 'scheduled' ? 'info' : 'default'} style={{ gap: spacing.xs }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="subheading">{formatDateTime(appt.startsAt)}</Text>
              <AppointmentStatusBadge status={appt.status} />
            </Row>
            <Text variant="secondary" color="textSecondary">
              {appt.durationMin} min · {MODE_LABEL[appt.mode]} · {appt.location}
            </Text>
          </Card>
        </Section>
      ) : null}

      {open ? (
        <Section title="Actions">
          {scheduling ? (
            <Card style={{ gap: spacing.md }}>
              <Text variant="subheading">{appt?.status === 'scheduled' ? 'Reschedule appointment' : 'Schedule appointment'}</Text>
              <ScheduleForm request={r} loading={schedule.loading} error={schedule.error?.fieldErrors?.location} onSubmit={(v) => void schedule.mutate(v)} />
              <Button title="Cancel" variant="ghost" onPress={() => setScheduling(false)} />
            </Card>
          ) : (
            <Button title={r.status === 'scheduled' ? 'Reschedule appointment' : 'Schedule appointment'} icon="calendar" onPress={() => setScheduling(true)} />
          )}
          <Button title="Add follow-up task" icon="check-square" variant="outline" onPress={() => setTaskOpen(true)} />
          <Button title="View student" icon="user" variant="outline" onPress={() => router.push(`/counsellor/student/${r.studentId}`)} />
          <Button
            title="Mark as completed"
            icon="check-circle"
            variant="secondary"
            onPress={() =>
              Alert.alert('Mark as completed?', 'The request will be closed and any scheduled appointment marked completed.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Complete', onPress: () => void setStatus.mutate('completed') },
              ])
            }
          />
          <Button
            title="Cancel request"
            variant="dangerOutline"
            onPress={() =>
              Alert.alert('Cancel this request?', 'The student will be notified.', [
                { text: 'Keep', style: 'cancel' },
                { text: 'Cancel request', style: 'destructive', onPress: () => void setStatus.mutate('cancelled') },
              ])
            }
          />
        </Section>
      ) : null}

      <ActionSheet visible={taskOpen} onClose={() => setTaskOpen(false)} title="Add follow-up task">
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Input placeholder="e.g. Share study-planning resources" value={taskTitle} onChangeText={setTaskTitle} maxLength={120} autoFocus />
          <Text variant="caption" color="textMuted">
            Due in two days. Tasks are visible only to you.
          </Text>
          <Button title="Add task" onPress={() => addTask.mutate()} loading={addTask.loading} disabled={taskTitle.trim().length < 3} />
        </View>
      </ActionSheet>
    </Screen>
  );
}
