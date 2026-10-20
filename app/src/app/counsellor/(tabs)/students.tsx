import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Avatar, Badge, Card, EmptyState, ErrorState, InfoNote, Input, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { formatRelativeDay } from '@/lib/dates';
import { api } from '@/services/api';
import { spacing } from '@/theme';

export default function CounsellorStudents() {
  const students = useQuery('counsellorStudents', () => api.counsellor.listStudents());
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (students.data ?? []).filter((x) => !s || x.studentName.toLowerCase().includes(s) || x.studentNumber?.toLowerCase().includes(s));
  }, [students.data, q]);

  return (
    <Screen title="Students" subtitle="Students you are authorised to support" onRefresh={students.refetch} refreshing={students.refreshing}>
      <InfoNote icon="lock">You can only see students whose requests are assigned to you. Access is recorded in the audit log.</InfoNote>
      <Input icon="search" placeholder="Search by name or student ID" value={q} onChangeText={setQ} maxLength={60} />
      {students.loading ? (
        <SkeletonCard />
      ) : students.error ? (
        <ErrorState message={students.error.message} onRetry={students.refetch} />
      ) : !shown.length ? (
        <EmptyState icon="users" title="No students yet" description="Students appear here once you accept their counselling requests." />
      ) : (
        <View style={{ gap: spacing.md }}>
          {shown.map((s) => (
            <Card key={s.studentId} onPress={() => router.push(`/counsellor/student/${s.studentId}`)} accessibilityLabel={s.studentName}>
              <Row>
                <Avatar name={s.studentName} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subheading">{s.studentName}</Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {[s.studentNumber, s.programme].filter(Boolean).join(' · ')}
                  </Text>
                  <Text variant="caption" color="textSecondary">
                    {s.nextAppointmentAt ? `Next session ${formatRelativeDay(s.nextAppointmentAt)}` : s.lastAppointmentAt ? `Last session ${formatRelativeDay(s.lastAppointmentAt)}` : 'No sessions yet'}
                  </Text>
                </View>
                {s.openRequests ? <Badge label={`${s.openRequests} open`} tone="info" /> : null}
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
