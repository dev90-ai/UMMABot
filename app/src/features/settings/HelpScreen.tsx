import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Card, Icon, ListGroup, ListItem, Row, Screen, Section, Text } from '@/components/ui';
import { config } from '@/config';
import { useSettings } from '@/hooks/queries';
import { colors, spacing } from '@/theme';

const FAQ = [
  {
    q: 'Is UMMABot a counsellor?',
    a: 'No. UMMABot is an AI assistant that offers general wellbeing support and practical suggestions. It cannot diagnose or treat any condition. You can request a human counsellor at any time.',
  },
  {
    q: 'Who can read my conversations?',
    a: 'Only you. Administrators cannot read AI conversations, and counsellors only see the counselling requests you send them.',
  },
  {
    q: 'What happens if I mention something serious?',
    a: 'A safety system checks every message. If it detects that you may be at risk, UMMABot shows immediate support options, such as emergency contacts and the counselling office.',
  },
  {
    q: 'How do I delete my data?',
    a: 'Go to Profile → Data management to export your data or delete conversations. To have your account permanently deleted, contact the data protection office listed below.',
  },
  {
    q: 'How quickly will a counsellor respond?',
    a: 'Requests are usually reviewed within two working days. Priority requests are reviewed first. For emergencies, use Emergency Support.',
  },
];

export default function HelpScreen() {
  const settings = useSettings();
  const [open, setOpen] = useState<number | null>(0);
  const s = settings.data;

  return (
    <Screen header="Help & support">
      <Section title="Frequently asked questions">
        <View style={{ gap: spacing.sm }}>
          {FAQ.map((f, i) => (
            <Card key={f.q} padding={0} elevated={false}>
              <Pressable
                onPress={() => setOpen(open === i ? null : i)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open === i }}
                style={{ padding: spacing.lg, gap: spacing.sm }}
              >
                <Row>
                  <Text variant="bodyMedium" style={{ flex: 1 }}>
                    {f.q}
                  </Text>
                  <Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
                </Row>
                {open === i ? (
                  <Text variant="secondary" color="textSecondary">
                    {f.a}
                  </Text>
                ) : null}
              </Pressable>
            </Card>
          ))}
        </View>
      </Section>

      <Section title="Contact">
        <ListGroup>
          <ListItem icon="mail" title="Counselling office" subtitle={s?.universitySupportEmail} onPress={() => s && Linking.openURL(`mailto:${s.universitySupportEmail}`)} />
          <ListItem icon="phone" title="Support phone" subtitle={s?.universitySupportPhone} onPress={() => s && Linking.openURL(`tel:${s.universitySupportPhone.replace(/[^\d+]/g, '')}`)} />
          <ListItem icon="map-pin" title="Visit us" subtitle={s?.counsellingOfficeLocation} />
          <ListItem icon="shield" title="Data protection contact" subtitle={s?.privacyContactEmail} onPress={() => s && Linking.openURL(`mailto:${s.privacyContactEmail}`)} last />
        </ListGroup>
      </Section>

      <Section title="About">
        <ListGroup>
          <ListItem icon="file-text" title="Privacy policy" onPress={() => router.push('/legal/privacy')} />
          <ListItem icon="book" title="Terms of use" onPress={() => router.push('/legal/terms')} />
          <ListItem icon="info" title="Version" value={`${config.appVersion}${config.isDemoMode ? ' (demo)' : ''}`} last />
        </ListGroup>
      </Section>
    </Screen>
  );
}
