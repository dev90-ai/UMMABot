import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppointmentStatusBadge } from '@/components/counselling/StatusBadge';
import { ActionSheet, Card, EmptyState, ErrorState, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL } from '@/data/labels';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatDateTime, formatRelativeDay } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { Appointment } from '@/types/domain';

export default function CounsellorAppointments() {
  const appts = useQuery('counsellorAppointments', () => api.counsellor.listAppointments());
  const [tab, setTab] = useState<Appointment['status']>('scheduled');
  const [active, setActive] = useState<Appointment | null>(null);

  const groups = useMemo(() => {
    const all = appts.data ?? [];
    return {
      scheduled: all.filter((a) => a.status === 'scheduled'),
      completed: all.filter((a) => a.status === 'completed').reverse(),
      cancelled: all.filter((a) => a.status === 'cancelled').reverse(),
    };
  }, [appts.data]);

  const update = async (a: Appointment, status: Appointment['status']) => {
    try {
      await api.counsellor.updateAppointmentStatus(a.id, status);
      invalidate('counsellorAppointments', 'counsellorDashboard', 'counsellorRequests', 'counsellorRequest');
      toast.success(status === 'completed' ? 'Marked as completed' : 'Appointment cancelled');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  const list = groups[tab];

  return (
    <Screen title="Appointments" onRefresh={appts.refetch} refreshing={appts.refreshing}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'scheduled', label: `Upcoming (${groups.scheduled.length})` },
          { value: 'completed', label: 'Completed' },
          { value: 'cancelled', label: 'Cancelled' },
        ]}
      />
      {appts.loading ? (
        <SkeletonCard />
      ) : appts.error ? (
        <ErrorState message={appts.error.message} onRetry={appts.refetch} />
      ) : !list.length ? (
        <EmptyState icon="calendar" title={`No ${tab === 'scheduled' ? 'upcoming' : tab} appointments`} />
      ) : (
        <View style={{ gap: spacing.md }}>
          {list.map((a) => (
            <Card
              key={a.id}
              onPress={() => (a.status === 'scheduled' ? setActive(a) : router.push(`/counsellor/request/${a.requestId}`))}
              accessibilityLabel={`${a.studentName}, ${formatDateTime(a.startsAt)}`}
              style={{ gap: spacing.xs }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="subheading">{a.studentName}</Text>
                <AppointmentStatusBadge status={a.status} />
              </Row>
              <Text variant="secondary" color="textSecondary">
                {formatRelativeDay(a.startsAt)} · {formatDateTime(a.startsAt)}
              </Text>
              <Text variant="caption" color="textMuted">
                {a.durationMin} min · {MODE_LABEL[a.mode]} · {a.location}
              </Text>
            </Card>
          ))}
        </View>
      )}
      <ActionSheet
        visible={!!active}
        onClose={() => setActive(null)}
        title={active ? `${active.studentName} · ${formatDateTime(active.startsAt)}` : undefined}
        actions={
          active
            ? [
                { label: 'Open request', icon: 'file-text', onPress: () => router.push(`/counsellor/request/${active.requestId}`) },
                { label: 'Mark as completed', icon: 'check-circle', onPress: () => void update(active, 'completed') },
                { label: 'Cancel appointment', icon: 'x-circle', destructive: true, onPress: () => void update(active, 'cancelled') },
              ]
            : []
        }
      />
    </Screen>
  );
}
