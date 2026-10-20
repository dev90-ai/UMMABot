import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppointmentStatusBadge, RequestStatusBadge } from '@/components/counselling/StatusBadge';
import { Badge, Button, Card, EmptyState, Row, Screen, Section, Segmented, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL, REASON_LABEL } from '@/data/labels';
import { useMyAppointments, useMyRequests, useWaitlist } from '@/hooks/queries';
import { invalidate } from '@/hooks/useQuery';
import { formatDate, formatDateTime, formatRelativeDay } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';

export default function MyCounselling() {
  const requests = useMyRequests();
  const appts = useMyAppointments();
  const waitlist = useWaitlist();
  const leave = async (id: string) => {
    try {
      await api.booking.leaveWaitlist(id);
      invalidate('waitlist');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');

  const now = Date.now();
  const upcoming = (appts.data ?? []).filter((a) => a.status === 'scheduled' && new Date(a.startsAt).getTime() > now);
  const past = (appts.data ?? []).filter((a) => !(a.status === 'scheduled' && new Date(a.startsAt).getTime() > now)).reverse();
  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <Screen
      header="Counselling"
      onRefresh={() => {
        void requests.refetch();
        void appts.refetch();
      }}
      refreshing={requests.refreshing}
    >
      <Button title="Book counselling" icon="plus" onPress={() => router.push('/counselling/request')} />

      {waitlist.data?.length ? (
        <Section title="Waiting list">
          {waitlist.data.map((w) => (
            <Card key={w.id} tone={w.status === 'notified' ? 'success' : 'default'} style={{ gap: spacing.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="bodyMedium">{w.counsellorName ?? 'Any counsellor'}</Text>
                <Badge label={w.status === 'notified' ? 'Slot available' : 'Waiting'} tone={w.status === 'notified' ? 'success' : 'warning'} />
              </Row>
              <Text variant="caption" color="textMuted">
                {REASON_LABEL[w.reason]} · joined {formatRelativeDay(w.createdAt)}
              </Text>
              {w.status === 'notified' ? (
                <Button title="Book now" size="sm" onPress={() => router.push('/counselling/request')} />
              ) : (
                <Text variant="caption" color="textSecondary">
                  We'll notify you as soon as a slot opens.
                </Text>
              )}
              <Text variant="caption" color="primary" onPress={() => void leave(w.id)} accessibilityRole="button">
                Leave waiting list
              </Text>
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title="Appointments">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: `Upcoming (${upcoming.length})` },
            { value: 'past', label: 'Past' },
          ]}
        />
        {appts.loading ? (
          <SkeletonCard />
        ) : !shown.length ? (
          <EmptyState icon="calendar" title={tab === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'} />
        ) : (
          shown.map((a) => (
            <Card key={a.id} onPress={() => router.push(`/counselling/${a.requestId}`)} accessibilityLabel={`Appointment ${formatDateTime(a.startsAt)}`} style={{ gap: spacing.xs }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="subheading">Counselling Session</Text>
                <AppointmentStatusBadge status={a.status} />
              </Row>
              <Text variant="secondary" color="textSecondary">
                {formatDateTime(a.startsAt)} · {a.durationMin} min
              </Text>
              <Text variant="caption" color="textMuted">
                {a.counsellorName} · {MODE_LABEL[a.mode]}
              </Text>
            </Card>
          ))
        )}
      </Section>

      <Section title="Booking history">
        {requests.loading ? (
          <SkeletonCard />
        ) : !requests.data?.length ? (
          <EmptyState icon="inbox" title="No bookings yet" description="Your counselling bookings and their status appear here." />
        ) : (
          <View style={{ gap: spacing.md }}>
            {requests.data.map((r) => (
              <Card key={r.id} onPress={() => router.push(`/counselling/${r.id}`)} accessibilityLabel={`${REASON_LABEL[r.reason]} request, ${r.status}`} style={{ gap: spacing.xs }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="bodyMedium">{REASON_LABEL[r.reason]}</Text>
                  <RequestStatusBadge status={r.status} />
                </Row>
                <Text variant="caption" color="textMuted">
                  Submitted {formatDate(r.createdAt)}
                  {r.counsellorName ? ` · ${r.counsellorName}` : ''}
                </Text>
              </Card>
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}
