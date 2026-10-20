import { router } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, Card, EmptyState, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { spacing } from '@/theme';

const KIND_LABEL = { emergency: 'Emergency', counselling: 'Counselling', campus: 'Campus', crisis_line: 'Crisis line' } as const;

export default function EmergencyContacts() {
  const contacts = useQuery('adminContacts', () => api.admin.listEmergencyContacts());
  return (
    <Screen header="Emergency contacts" onRefresh={contacts.refetch} refreshing={contacts.refreshing}>
      <InfoNote icon="alert-triangle" tone="warning">
        These contacts appear on the crisis-support screen for every user, including signed-out users. Verify each number before publishing.
      </InfoNote>
      <Button title="Add contact" icon="plus" onPress={() => router.push('/admin/contact/new')} />
      {contacts.loading ? (
        <SkeletonCard />
      ) : !contacts.data?.length ? (
        <EmptyState title="No contacts" />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {contacts.data.map((c) => (
            <Card key={c.id} onPress={() => router.push(`/admin/contact/${c.id}`)} accessibilityLabel={`Edit ${c.label}`} style={{ gap: 4 }} padding={spacing.md}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Badge label={KIND_LABEL[c.kind]} tone={c.kind === 'emergency' ? 'danger' : 'primary'} />
                {!c.active ? <Badge label="Hidden" /> : null}
              </Row>
              <Text variant="bodyMedium">{c.label}</Text>
              <Text variant="secondary" color="primary">
                {c.phone}
              </Text>
              <Text variant="caption" color="textMuted">
                {c.availability} · Order {c.sortOrder}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
