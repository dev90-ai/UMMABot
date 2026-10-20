import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Row, Screen, Segmented, Text } from '@/components/ui';
import { useMutation } from '@/hooks/useQuery';
import { formatDate } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { useAuth, useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { spacing } from '@/theme';

/** Profile information (all roles). Email and role are managed by the university. */
export default function AccountScreen() {
  const profile = useProfile();
  const { setProfile } = useAuth();
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [programme, setProgramme] = useState(profile.programme ?? '');
  const [faculty, setFaculty] = useState(profile.faculty ?? '');
  const [year, setYear] = useState(String(profile.yearOfStudy ?? ''));
  const isStudent = profile.role === 'student';

  const save = useMutation(async () => {
    const p = await api.profile.update({
      fullName,
      phone: phone.trim() || null,
      programme: programme.trim() || null,
      faculty: faculty.trim() || null,
      yearOfStudy: year ? Number(year) : null,
    });
    setProfile(p);
    toast.success('Profile updated');
    router.back();
  });
  const fe = save.error?.fieldErrors ?? {};

  return (
    <Screen header="Profile information" keyboard footer={<Button title="Save changes" onPress={() => save.mutate()} loading={save.loading} />}>
      <Input label="Full name" value={fullName} onChangeText={setFullName} error={fe.fullName} maxLength={80} />
      <Input label="Phone (optional)" value={phone} onChangeText={setPhone} error={fe.phone} keyboardType="phone-pad" maxLength={20} hint="Only visible to counsellors you are working with." />

      {isStudent ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.sm }}>
            University information
          </Text>
          <Input label="Faculty / School" value={faculty} onChangeText={setFaculty} error={fe.faculty} maxLength={80} />
          <Input label="Programme" value={programme} onChangeText={setProgramme} error={fe.programme} maxLength={80} />
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" color="textSecondary">
              Year of study
            </Text>
            <Segmented
              value={year || '0'}
              onChange={(v) => setYear(v === '0' ? '' : v)}
              options={[
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
                { value: '4', label: '4' },
                { value: '5', label: '5+' },
              ]}
            />
          </View>
        </>
      ) : null}

      <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
        {[
          ['University email', profile.email],
          ...(isStudent ? [['Student ID', profile.studentId ?? 'Not provided']] : []),
          ['Role', profile.role.charAt(0).toUpperCase() + profile.role.slice(1)],
          ['Member since', formatDate(profile.createdAt)],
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
        <Text variant="caption" color="textMuted">
          To change your email or student ID, contact the university support office.
        </Text>
      </Card>
    </Screen>
  );
}
