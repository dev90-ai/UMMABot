import { router } from 'expo-router';

import { Badge, Card, EmptyState, ErrorState, Icon, IconButton, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { SUPPORT_CATEGORY_LABEL } from '@/data/wellbeingExtras';
import { useQuery } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

/** Admin list of the UMMA Support Directory shown to students. */
export default function ServicesAdmin() {
  const q = useQuery('adminServices', () => api.admin.listSupportServices());
  return (
    <Screen
      header="Support directory"
      headerRight={<IconButton icon="plus" label="Add service" onPress={() => router.push('/admin/services/new')} />}
      onRefresh={q.refetch}
      refreshing={q.refreshing}
    >
      <InfoNote icon="info">Tap a service to change its phone number, email, hours or location. Changes appear for students immediately. Replace any sample numbers with verified university contacts.</InfoNote>
      {q.loading ? (
        <SkeletonCard lines={4} />
      ) : q.error ? (
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      ) : !q.data?.length ? (
        <EmptyState icon="book" title="No services yet" actionLabel="Add service" onAction={() => router.push('/admin/services/new')} />
      ) : (
        q.data.map((s) => (
          <Card key={s.id} onPress={() => router.push(`/admin/services/${s.id}`)} accessibilityLabel={`Edit ${s.name}`} style={{ gap: spacing.xs }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="bodyMedium" style={{ flex: 1 }}>
                {s.name}
              </Text>
              {!s.active ? <Badge label="Hidden" tone="neutral" /> : null}
              <Icon name="edit-2" size={16} color={colors.textMuted} />
            </Row>
            <Text variant="caption" color="textMuted">
              {SUPPORT_CATEGORY_LABEL[s.category]}
              {s.phone ? ` · ${s.phone}` : ''}
            </Text>
          </Card>
        ))
      )}
    </Screen>
  );
}
