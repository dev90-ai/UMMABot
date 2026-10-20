import { router, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { AppointmentStatusBadge, RequestStatusBadge } from '@/components/counselling/StatusBadge';
import { Button, Card, EmptyState, Icon, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL, REASON_LABEL, STATUS_DESCRIPTION, TIME_LABEL } from '@/data/labels';
import { useMyAppointments } from '@/hooks/queries';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatDate, formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { CounsellingStatus } from '@/types/domain';

const STEPS: CounsellingStatus[] = ['pending', 'assigned', 'scheduled', 'completed'];

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const req = useQuery(`myRequest:${id}`, () => api.counselling.getRequest(id), { staleMs: 5000 });
  const appts = useMyAppointments();
  const cancel = useMutation(async (appointmentId?: string) => {
    if (appointmentId) await api.booking.cancel(appointmentId);
    else await api.counselling.cancelRequest(id);
    invalidate('myRequest', 'myRequests', 'myAppointments', 'slots');
    toast.success(appointmentId ? 'Booking cancelled' : 'Request cancelled');
  });

  if (req.loading) {
    return (
      <Screen header="Counselling booking">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  const r = req.data;
  if (!r) {
    return (
      <Screen header="Counselling booking">
        <EmptyState title="Request not found" description={req.error?.message} />
      </Screen>
    );
  }

  const appt = (appts.data ?? []).filter((a) => a.requestId === r.id).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
  const currentIdx = STEPS.indexOf(r.status);
  const canCancel = r.status === 'pending' || r.status === 'assigned' || r.status === 'scheduled';
  const upcomingAppt = appt && appt.status === 'scheduled' && new Date(appt.startsAt).getTime() > Date.now() ? appt : null;

  return (
    <Screen header="Counselling booking" onRefresh={req.refetch} refreshing={req.refreshing}>
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="heading">{REASON_LABEL[r.reason]}</Text>
          <RequestStatusBadge status={r.status} />
        </Row>
        <Text variant="secondary" color="textSecondary">
          {STATUS_DESCRIPTION[r.status]}
        </Text>
      </Card>

      {r.status !== 'cancelled' ? (
        <Card style={{ gap: 0 }}>
          {STEPS.map((s, i) => {
            const reached = i <= currentIdx;
            return (
              <View key={s} style={styles.step}>
                <View style={styles.rail}>
                  <View style={[styles.node, reached && styles.nodeOn]}>{reached ? <Icon name="check" size={11} color={colors.textInverse} /> : null}</View>
                  {i < STEPS.length - 1 ? <View style={[styles.line, i < currentIdx && styles.lineOn]} /> : null}
                </View>
                <Text variant="bodyMedium" color={reached ? 'text' : 'textMuted'} style={{ paddingBottom: spacing.lg }}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </Text>
              </View>
            );
          })}
        </Card>
      ) : null}

      {appt ? (
        <Card tone={appt.status === 'scheduled' ? 'info' : 'default'} style={{ gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="subheading">Appointment</Text>
            <AppointmentStatusBadge status={appt.status} />
          </Row>
          {appt.reference ? (
            <Row gap={spacing.sm}>
              <Icon name="hash" size={16} color={colors.textSecondary} />
              <Text variant="secondary" selectable style={{ fontFamily: 'Inter_600SemiBold', letterSpacing: 1 }}>
                {appt.reference}
              </Text>
            </Row>
          ) : null}
          {[
            ['calendar', formatDateTime(appt.startsAt)],
            ['clock', `${appt.durationMin} minutes`],
            ['user', appt.counsellorName],
            ['map-pin', `${MODE_LABEL[appt.mode]} · ${appt.location}`],
          ].map(([icon, text]) => (
            <Row key={icon} gap={spacing.sm}>
              <Icon name={icon} size={16} color={colors.textSecondary} />
              <Text variant="secondary">{text}</Text>
            </Row>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <Text variant="subheading">Request details</Text>
        {[
          ['Preferred date', formatDate(r.preferredDate + 'T12:00:00')],
          ['Preferred time', TIME_LABEL[r.preferredTime]],
          ['Session type', MODE_LABEL[r.preferredMode]],
          ['Priority', r.urgency === 'priority' ? 'Priority' : 'Routine'],
          ['Counsellor', r.counsellorName ?? 'Not yet assigned'],
          ['Submitted', formatDateTime(r.createdAt)],
        ].map(([k, v]) => (
          <Row key={k} style={{ justifyContent: 'space-between' }}>
            <Text variant="secondary" color="textSecondary">
              {k}
            </Text>
            <Text variant="secondary" style={{ flexShrink: 1, textAlign: 'right' }}>
              {v}
            </Text>
          </Row>
        ))}
        {r.details ? (
          <View style={{ gap: spacing.xs }}>
            <Text variant="secondary" color="textSecondary">
              Additional information
            </Text>
            <Text variant="secondary">{r.details}</Text>
          </View>
        ) : null}
      </Card>

      {upcomingAppt ? (
        <Button
          title="Reschedule"
          icon="calendar"
          variant="outline"
          onPress={() => router.push({ pathname: '/counselling/reschedule', params: { id: upcomingAppt.id, counsellorId: upcomingAppt.counsellorId } })}
        />
      ) : null}
      {canCancel ? (
        <Button
          title={upcomingAppt ? 'Cancel booking' : 'Cancel request'}
          variant="dangerOutline"
          loading={cancel.loading}
          onPress={() =>
            Alert.alert(upcomingAppt ? 'Cancel this booking?' : 'Cancel this request?', upcomingAppt ? 'The time will be released to other students.' : 'Any scheduled appointment for this request will also be cancelled.', [
              { text: 'Keep it', style: 'cancel' },
              { text: 'Cancel', style: 'destructive', onPress: () => void cancel.mutate(upcomingAppt?.id) },
            ])
          }
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 20 },
  node: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  nodeOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  line: { flex: 1, width: 2, backgroundColor: colors.border, minHeight: 18 },
  lineOn: { backgroundColor: colors.primary },
});
