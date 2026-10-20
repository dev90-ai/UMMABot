import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { RequestCard } from '@/components/counselling/RequestCard';
import { AppointmentStatusBadge } from '@/components/counselling/StatusBadge';
import { ActionSheet, Card, Chip, EmptyState, ErrorState, InfoNote, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { MODE_LABEL, STATUS_LABEL } from '@/data/labels';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { CounsellingRequest, CounsellingStatus } from '@/types/domain';

export default function AdminCounselling() {
  const [view, setView] = useState<'requests' | 'appointments'>('requests');
  const [status, setStatus] = useState<CounsellingStatus | 'all'>('pending');
  const [assigning, setAssigning] = useState<CounsellingRequest | null>(null);
  const reqs = useQuery('adminRequests', () => api.admin.listRequests());
  const appts = useQuery('adminAppointments', () => api.admin.listAppointments());
  const counsellors = useQuery('adminCounsellors', () => api.admin.listCounsellors(), { staleMs: 60_000 });

  const shown = useMemo(() => (reqs.data ?? []).filter((r) => status === 'all' || r.status === status), [reqs.data, status]);

  const assign = async (r: CounsellingRequest, counsellorId: string) => {
    try {
      await api.admin.assignRequest(r.id, counsellorId);
      invalidate('adminRequests', 'adminStats');
      toast.success('Request assigned');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen
      title="Counselling"
      subtitle="Requests and appointments"
      onRefresh={() => {
        void reqs.refetch();
        void appts.refetch();
      }}
      refreshing={reqs.refreshing}
    >
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'requests', label: 'Requests' },
          { value: 'appointments', label: 'Appointments' },
        ]}
      />

      {view === 'requests' ? (
        <>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {(['all', 'pending', 'assigned', 'scheduled', 'completed', 'cancelled'] as const).map((s) => (
              <Chip key={s} label={s === 'all' ? 'All' : STATUS_LABEL[s]} selected={status === s} onPress={() => setStatus(s)} />
            ))}
          </Row>
          <InfoNote icon="eye-off">Students' written details are visible only to the assigned counsellor. Tap a request to assign or reassign it.</InfoNote>
          {reqs.loading ? (
            <SkeletonCard />
          ) : reqs.error ? (
            <ErrorState message={reqs.error.message} onRetry={reqs.refetch} />
          ) : !shown.length ? (
            <EmptyState icon="inbox" title="No requests" />
          ) : (
            <View style={{ gap: spacing.md }}>
              {shown.map((r) => (
                <RequestCard key={r.id} request={r} showCounsellor onPress={() => (r.status === 'completed' || r.status === 'cancelled' ? undefined : setAssigning(r))} />
              ))}
            </View>
          )}
        </>
      ) : appts.loading ? (
        <SkeletonCard />
      ) : !appts.data?.length ? (
        <EmptyState icon="calendar" title="No appointments" />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {appts.data.map((a) => (
            <Card key={a.id} style={{ gap: 2 }} padding={spacing.md}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="bodyMedium">{formatDateTime(a.startsAt)}</Text>
                <AppointmentStatusBadge status={a.status} />
              </Row>
              <Text variant="caption" color="textSecondary">
                {a.studentName} with {a.counsellorName}
              </Text>
              <Text variant="caption" color="textMuted">
                {a.durationMin} min · {MODE_LABEL[a.mode]}
              </Text>
            </Card>
          ))}
        </View>
      )}

      <ActionSheet
        visible={!!assigning}
        onClose={() => setAssigning(null)}
        title={assigning ? `Assign ${assigning.studentName}'s request` : undefined}
        actions={(counsellors.data ?? []).map((c) => ({
          label: `${c.fullName}${assigning?.counsellorId === c.id ? ' (current)' : ''}`,
          icon: 'user',
          onPress: () => assigning && void assign(assigning, c.id),
        }))}
      />
    </Screen>
  );
}
