import { Alert, View } from 'react-native';

import { Avatar, Badge, Card, DemoBadge, Row, Text } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';
import type { Profile } from '@/types/domain';

const ROLE_LABEL = { student: 'Student', counsellor: 'Counsellor', admin: 'Administrator' } as const;

export function ProfileHeader({ profile }: { profile: Profile }) {
  const lines = [
    profile.title,
    profile.role === 'student' && profile.programme ? profile.programme : null,
    profile.role === 'student' && profile.yearOfStudy ? `Year ${profile.yearOfStudy}${profile.studentId ? ` · ${profile.studentId}` : ''}` : null,
  ].filter(Boolean);

  return (
    <Card style={{ gap: spacing.md }}>
      <Row>
        <Avatar name={profile.fullName} size={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{profile.fullName}</Text>
          <Text variant="secondary" color="textSecondary" numberOfLines={1}>
            {profile.email}
          </Text>
          <Row gap={spacing.xs} style={{ marginTop: 4, flexWrap: 'wrap' }}>
            <Badge label={ROLE_LABEL[profile.role]} tone="primary" />
            {profile.isDemo ? <DemoBadge /> : null}
          </Row>
        </View>
      </Row>
      {lines.length ? (
        <View style={{ gap: 2 }}>
          <Text variant="overline" color="textMuted">
            {profile.role === 'student' ? 'UMMA University' : 'UMMA University · Staff'}
          </Text>
          {lines.map((l) => (
            <Text key={l} variant="secondary" color="textSecondary">
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function useConfirmSignOut() {
  const { signOut } = useAuth();
  return () =>
    Alert.alert('Log out?', 'You will need to sign in again to access UMMABot.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut('user') },
    ]);
}
