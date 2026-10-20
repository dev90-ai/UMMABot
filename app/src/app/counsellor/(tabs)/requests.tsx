import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { RequestCard } from '@/components/counselling/RequestCard';
import { EmptyState, ErrorState, InfoNote, Screen, Segmented, SkeletonCard } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { spacing } from '@/theme';

type Filter = 'queue' | 'active' | 'closed';

export default function CounsellorRequests() {
  const profile = useProfile();
  const reqs = useQuery('counsellorRequests', () => api.counsellor.listRequests(), { staleMs: 10_000 });
  const [filter, setFilter] = useState<Filter>('queue');

  const groups = useMemo(() => {
    const all = reqs.data ?? [];
    return {
      queue: all.filter((r) => r.status === 'pending' && !r.counsellorId),
      active: all.filter((r) => r.counsellorId === profile.id && (r.status === 'assigned' || r.status === 'scheduled')),
      closed: all.filter((r) => r.counsellorId === profile.id && (r.status === 'completed' || r.status === 'cancelled')),
    };
  }, [reqs.data, profile.id]);

  const shown = groups[filter];

  return (
    <Screen title="Requests" subtitle="Counselling requests shared with you" onRefresh={reqs.refetch} refreshing={reqs.refreshing}>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'queue', label: `Queue (${groups.queue.length})` },
          { value: 'active', label: `Mine (${groups.active.length})` },
          { value: 'closed', label: 'Closed' },
        ]}
      />
      {filter === 'queue' ? (
        <InfoNote icon="eye-off">Queue requests show limited student details until you accept them. Priority requests appear first.</InfoNote>
      ) : null}
      {reqs.loading ? (
        <SkeletonCard />
      ) : reqs.error ? (
        <ErrorState message={reqs.error.message} onRetry={reqs.refetch} />
      ) : !shown.length ? (
        <EmptyState icon="inbox" title={filter === 'queue' ? 'The queue is empty' : 'No requests here'} />
      ) : (
        <View style={{ gap: spacing.md }}>
          {shown.map((r) => (
            <RequestCard key={r.id} request={r} onPress={() => router.push(`/counsellor/request/${r.id}`)} />
          ))}
        </View>
      )}
    </Screen>
  );
}
