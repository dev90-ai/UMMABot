import { router } from 'expo-router';

import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { ProfileHeader, useConfirmSignOut } from '@/components/profile/ProfileHeader';
import { ListGroup, ListItem, Screen, Section, Text } from '@/components/ui';
import { config } from '@/config';
import { useProfile } from '@/providers/AuthProvider';

export default function AdminSettings() {
  const profile = useProfile();
  const confirmSignOut = useConfirmSignOut();
  return (
    <Screen title="Settings">
      <Section title="Support & safety">
        <ListGroup>
          <ListItem icon="phone-call" title="Emergency contacts" subtitle="Shown on the crisis-support screen" onPress={() => router.push('/admin/contacts')} />
          <ListItem icon="map-pin" title="University support contacts" subtitle="Counselling office email, phone, location" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'support' } })} />
          <ListItem icon="book" title="UMMA support directory" subtitle="Services listed for students" onPress={() => router.push('/admin/services')} />
          <ListItem icon="alert-octagon" title="Crisis message" subtitle="English and Somali text shown in a crisis" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'crisis' } })} last />
        </ListGroup>
      </Section>
      <Section title="Configuration">
        <ListGroup>
          <ListItem icon="cpu" title="AI configuration" subtitle="Availability, model, limits and disclaimer" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'ai' } })} />
          <ListItem icon="calendar" title="Booking rules" subtitle="Session length and booking limits" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'booking' } })} />
          <ListItem icon="shield" title="Peer support moderation" subtitle="Held and reported posts" onPress={() => router.push('/admin/moderation')} />
          <ListItem icon="bell" title="Notification configuration" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'notifications' } })} />
          <ListItem icon="shield" title="Privacy information" subtitle="Data contact and retention" onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'privacy' } })} />
          <ListItem icon="info" title="App information" value={config.appVersion} onPress={() => router.push({ pathname: '/admin/app-settings', params: { section: 'app' } })} last />
        </ListGroup>
      </Section>
      <AppearanceSection />
      <Section title="Oversight">
        <ListGroup>
          <ListItem icon="file" title="Download report" subtitle="Service usage summary as a PDF" onPress={() => router.push('/admin/me/report')} />
          <ListItem icon="list" title="Audit log" subtitle="Administrative and staff actions" onPress={() => router.push('/admin/audit-log')} last />
        </ListGroup>
      </Section>
      <Section title="My account">
        <ProfileHeader profile={profile} />
        <ListGroup>
          <ListItem icon="user" title="Profile" onPress={() => router.push('/admin/me/account')} />
          <ListItem icon="lock" title="Security" onPress={() => router.push('/admin/me/security')} />
          <ListItem icon="file-text" title="Privacy policy" onPress={() => router.push('/legal/privacy')} />
          <ListItem icon="log-out" title="Log out" danger onPress={confirmSignOut} last />
        </ListGroup>
      </Section>
      <Text variant="caption" color="textMuted" align="center">
        UMMABot Administration · {config.isDemoMode ? 'Demo mode' : 'Production'}
      </Text>
    </Screen>
  );
}
