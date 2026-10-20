import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Avatar, Badge, Button, Card, DemoBadge, EmptyState, InfoNote, Row, Screen, Section, Segmented, SkeletonCard, Text } from '@/components/ui';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatDate, formatRelativeDay } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { Role } from '@/types/domain';

const ROLE_LABEL: Record<Role, string> = { student: 'Student', counsellor: 'Counsellor', admin: 'Administrator' };

export default function AdminUser() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useProfile();
  const user = useQuery(`adminUser:${id}`, () => api.admin.getUser(id));
  const [role, setRole] = useState<Role | null>(null);

  const setStatus = useMutation(async (status: 'active' | 'deactivated') => {
    await api.admin.setUserStatus(id, status);
    invalidate('adminUser', 'adminUsers', 'adminStats');
    toast.success(status === 'active' ? 'Account activated' : 'Account deactivated');
  });
  const changeRole = useMutation(async (r: Role) => {
    await api.admin.setUserRole(id, r);
    invalidate('adminUser', 'adminUsers', 'adminStats');
    setRole(null);
    toast.success(`Role changed to ${ROLE_LABEL[r]}`);
  });

  if (user.loading) {
    return (
      <Screen header="Account">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  const u = user.data;
  if (!u) {
    return (
      <Screen header="Account">
        <EmptyState title="User not found" description={user.error?.message} />
      </Screen>
    );
  }
  const self = u.id === me.id;
  const selectedRole = role ?? u.role;

  return (
    <Screen header="Account">
      <Card style={{ gap: spacing.md }}>
        <Row>
          <Avatar name={u.fullName} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading">{u.fullName}</Text>
            <Text variant="secondary" color="textSecondary">
              {u.email}
            </Text>
            <Row gap={spacing.xs} style={{ marginTop: 4 }}>
              <Badge label={ROLE_LABEL[u.role]} tone="primary" />
              <Badge label={u.status === 'active' ? 'Active' : 'Deactivated'} tone={u.status === 'active' ? 'success' : 'neutral'} />
              {u.isDemo ? <DemoBadge /> : null}
            </Row>
          </View>
        </Row>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        {[
          ...(u.role === 'student' ? [['Student ID', u.studentId ?? '—'], ['Programme', u.programme ?? '—'], ['Year', u.yearOfStudy ? String(u.yearOfStudy) : '—']] : [['Title', u.title ?? '—']]),
          ['Joined', formatDate(u.createdAt)],
          ['Last active', u.lastActiveAt ? formatRelativeDay(u.lastActiveAt) : 'Never'],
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
      </Card>

      <InfoNote icon="eye-off">Wellbeing data, journals and AI conversations are private to the student and are not shown here.</InfoNote>

      {self ? (
        <InfoNote icon="info" tone="info">
          You cannot change your own role or status. Ask another administrator.
        </InfoNote>
      ) : (
        <>
          <Section title="Role">
            <Segmented
              value={selectedRole}
              onChange={setRole}
              options={[
                { value: 'student', label: 'Student' },
                { value: 'counsellor', label: 'Counsellor' },
                { value: 'admin', label: 'Admin' },
              ]}
            />
            {role && role !== u.role ? (
              <Button
                title={`Change role to ${ROLE_LABEL[role]}`}
                loading={changeRole.loading}
                onPress={() =>
                  Alert.alert('Change role?', `${u.fullName} will become a ${ROLE_LABEL[role]}. This changes what they can access.`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Change role', onPress: () => void changeRole.mutate(role) },
                  ])
                }
              />
            ) : null}
          </Section>
          <Section title="Account status">
            {u.status === 'active' ? (
              <Button
                title="Deactivate account"
                variant="dangerOutline"
                loading={setStatus.loading}
                onPress={() =>
                  Alert.alert('Deactivate account?', `${u.fullName} will be signed out and unable to sign in until reactivated.`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Deactivate', style: 'destructive', onPress: () => void setStatus.mutate('deactivated') },
                  ])
                }
              />
            ) : (
              <Button title="Activate account" variant="secondary" loading={setStatus.loading} onPress={() => void setStatus.mutate('active')} />
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}
