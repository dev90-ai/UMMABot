import { router } from 'expo-router';

import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { ProfileHeader, useConfirmSignOut } from '@/components/profile/ProfileHeader';
import { ListGroup, ListItem, Screen, Section, Text } from '@/components/ui';
import { config } from '@/config';
import { useProfile } from '@/providers/AuthProvider';

export default function Profile() {
  const profile = useProfile();
  const confirmSignOut = useConfirmSignOut();

  return (
    <Screen title="Profile">
      <ProfileHeader profile={profile} />

      <Section title="Account">
        <ListGroup>
          <ListItem icon="user" title="Profile information" subtitle="Name, contact and university details" onPress={() => router.push('/settings/account')} />
          <ListItem icon="lock" title="Account settings & security" subtitle="Password and session" onPress={() => router.push('/settings/security')} last />
        </ListGroup>
      </Section>

      <Section title="Preferences">
        <ListGroup>
          <ListItem icon="shield" title="Privacy settings" onPress={() => router.push('/settings/privacy')} />
          <ListItem icon="bell" title="Notification settings" onPress={() => router.push('/settings/notifications')} />
          <ListItem icon="cpu" title="AI preferences" subtitle="Tone, length and conversation settings" onPress={() => router.push('/settings/ai')} last />
        </ListGroup>
      </Section>

      <AppearanceSection />

      <Section title="Support">
        <ListGroup>
          <ListItem icon="calendar" title="My counselling" subtitle="Requests and appointments" onPress={() => router.push('/counselling')} />
          <ListItem icon="clipboard" title="Check-in history" onPress={() => router.push('/checkin')} />
          <ListItem icon="life-buoy" title="Emergency support" onPress={() => router.push('/crisis')} />
          <ListItem icon="help-circle" title="Help and support" onPress={() => router.push('/settings/help')} last />
        </ListGroup>
      </Section>

      <Section title="Data & legal">
        <ListGroup>
          <ListItem icon="file" title="Download report" subtitle="Your wellbeing summary as a PDF" onPress={() => router.push('/settings/report')} />
          <ListItem icon="database" title="Data management" subtitle="Export your data or delete conversations" onPress={() => router.push('/settings/data')} />
          <ListItem icon="file-text" title="Privacy policy" onPress={() => router.push('/legal/privacy')} />
          <ListItem icon="book" title="Terms of use" onPress={() => router.push('/legal/terms')} last />
        </ListGroup>
      </Section>

      <ListGroup>
        <ListItem icon="log-out" title="Log out" danger onPress={confirmSignOut} last />
      </ListGroup>

      <Text variant="caption" color="textMuted" align="center">
        UMMABot {config.appVersion}
        {config.isDemoMode ? ' · Demo mode (sample data only)' : ''}
      </Text>
    </Screen>
  );
}
