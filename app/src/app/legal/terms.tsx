import { View } from 'react-native';

import { Card, Screen, Text } from '@/components/ui';
import { spacing } from '@/theme';

const TERMS: { title: string; body: string }[] = [
  {
    title: '1. About UMMABot',
    body: 'UMMABot is a wellbeing support service provided to UMMA University students. It offers AI-assisted conversations, self-help tools, educational resources and a way to book counselling.',
  },
  {
    title: '2. Not medical or emergency care',
    body: 'UMMABot does not provide diagnosis, treatment, therapy or emergency services. The AI assistant is not a doctor, psychologist, psychiatrist or counsellor. If you are in danger or at risk of harming yourself, contact emergency services or the university counselling office immediately.',
  },
  {
    title: '3. Eligibility',
    body: 'The service is intended for adult (18+) students and staff of UMMA University with a valid university email address.',
  },
  {
    title: '4. Your responsibilities',
    body: 'Keep your password secure, do not share your account, and use the service respectfully. Do not attempt to misuse, disrupt or circumvent the safety and security features of the service.',
  },
  {
    title: '5. AI-generated content',
    body: 'AI responses are generated automatically and may sometimes be inaccurate or unsuitable. Use your judgement, and report any response that concerns you using the report option in the chat.',
  },
  {
    title: '6. Counselling bookings',
    body: 'Bookings for available slots are confirmed instantly. If you cannot attend, please cancel or reschedule in the app so the time can go to another student. Counsellors may occasionally need to move a session, and you will be notified if they do.',
  },
  {
    title: '7. Privacy',
    body: 'Your information is handled as described in the Privacy Policy, in line with the Kenya Data Protection Act, 2019.',
  },
  {
    title: '8. Changes and termination',
    body: 'The university may update these terms or suspend accounts that breach them. You may ask the university data protection office to delete your account at any time.',
  },
];

export default function Terms() {
  return (
    <Screen header="Terms of use">
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">Terms of use</Text>
        <Text variant="secondary" color="textSecondary">
          Effective 1 October 2026.
        </Text>
      </View>
      <Card style={{ gap: spacing.lg }}>
        {TERMS.map((t) => (
          <View key={t.title} style={{ gap: spacing.xs }}>
            <Text variant="subheading">{t.title}</Text>
            <Text variant="secondary" color="textSecondary">
              {t.body}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
