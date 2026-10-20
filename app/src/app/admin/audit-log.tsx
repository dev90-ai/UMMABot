import { View } from 'react-native';

import { EmptyState, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

export default function AuditLog() {
  const log = useQuery('adminAudit', () => api.admin.auditLog());
  return (
    <Screen header="Audit log" onRefresh={log.refetch} refreshing={log.refreshing}>
      <InfoNote icon="list">Records who changed what and when. Entries are append-only and never include wellbeing content.</InfoNote>
      {log.loading ? (
        <SkeletonCard lines={6} />
      ) : !log.data?.length ? (
        <EmptyState icon="list" title="No entries" />
      ) : (
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
          {log.data.map((e, i) => (
            <View key={e.id} style={{ padding: spacing.md, gap: 2, borderBottomWidth: i < log.data!.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label" style={{ fontFamily: 'Inter_600SemiBold' }}>
                  {e.action}
                </Text>
                <Text variant="caption" color="textMuted">
                  {formatDateTime(e.createdAt)}
                </Text>
              </Row>
              <Text variant="caption" color="textSecondary">
                {e.actorName} · {e.target}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
