import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Avatar, Badge, Card, EmptyState, ErrorState, Input, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { formatRelativeDay } from '@/lib/dates';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { Role } from '@/types/domain';

export default function AdminUsers() {
  const [role, setRole] = useState<Role>('student');
  const [q, setQ] = useState('');
  const users = useQuery('adminUsers', () => api.admin.listUsers());

  const counts = useMemo(() => {
    const all = users.data ?? [];
    return { student: all.filter((u) => u.role === 'student').length, counsellor: all.filter((u) => u.role === 'counsellor').length, admin: all.filter((u) => u.role === 'admin').length };
  }, [users.data]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (users.data ?? []).filter((u) => u.role === role && (!s || u.fullName.toLowerCase().includes(s) || u.email.includes(s) || u.studentId?.toLowerCase().includes(s)));
  }, [users.data, role, q]);

  return (
    <Screen title="Users" subtitle="Manage accounts and roles" onRefresh={users.refetch} refreshing={users.refreshing}>
      <Segmented
        value={role}
        onChange={setRole}
        options={[
          { value: 'student', label: `Students (${counts.student})` },
          { value: 'counsellor', label: `Counsellors (${counts.counsellor})` },
          { value: 'admin', label: `Admins (${counts.admin})` },
        ]}
      />
      <Input icon="search" placeholder="Search name, email or ID" value={q} onChangeText={setQ} autoCapitalize="none" maxLength={60} />
      {users.loading ? (
        <SkeletonCard />
      ) : users.error ? (
        <ErrorState message={users.error.message} onRetry={users.refetch} />
      ) : !shown.length ? (
        <EmptyState icon="users" title="No users found" />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {shown.map((u) => (
            <Card key={u.id} onPress={() => router.push(`/admin/user/${u.id}`)} accessibilityLabel={`${u.fullName}, ${u.status}`} padding={spacing.md}>
              <Row>
                <Avatar name={u.fullName} size={40} tone={u.status === 'active' ? 'primary' : 'muted'} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {u.fullName}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {u.email}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {u.lastActiveAt ? `Active ${formatRelativeDay(u.lastActiveAt)}` : 'Never active'}
                  </Text>
                </View>
                <Badge label={u.status === 'active' ? 'Active' : 'Deactivated'} tone={u.status === 'active' ? 'success' : 'neutral'} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
