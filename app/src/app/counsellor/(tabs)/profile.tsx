import { router } from 'expo-router';

import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { ProfileHeader, useConfirmSignOut } from '@/components/profile/ProfileHeader';
import { ListGroup, ListItem, Screen, Section } from '@/components/ui';
import { useProfile } from '@/providers/AuthProvider';

export default function CounsellorProfile() {
  const profile = useProfile();
  const confirmSignOut = useConfirmSignOut();
  return (
    <Screen title="Profile">
      <ProfileHeader profile={profile} />
      <Section title="Work">
        <ListGroup>
          <ListItem icon="clock" title="Availability" subtitle="Weekly hours and blocked times" onPress={() => router.push('/counsellor/availability')} />
          <ListItem icon="file" title="Download report" subtitle="Your counselling activity as a PDF" onPress={() => router.push('/counsellor/settings/report')} last />
        </ListGroup>
      </Section>
      <Section title="Account">
        <ListGroup>
          <ListItem icon="user" title="Counsellor profile" onPress={() => router.push('/counsellor/settings/account')} />
          <ListItem icon="settings" title="Notification settings" onPress={() => router.push('/counsellor/settings/notifications')} />
          <ListItem icon="lock" title="Security" subtitle="Password and session" onPress={() => router.push('/counsellor/settings/security')} last />
        </ListGroup>
      </Section>
      <AppearanceSection />
      <Section title="Support">
        <ListGroup>
          <ListItem icon="help-circle" title="Help and support" onPress={() => router.push('/counsellor/settings/help')} />
          <ListItem icon="file-text" title="Privacy policy" onPress={() => router.push('/legal/privacy')} last />
        </ListGroup>
      </Section>
      <ListGroup>
        <ListItem icon="log-out" title="Log out" danger onPress={confirmSignOut} last />
      </ListGroup>
    </Screen>
  );
}
