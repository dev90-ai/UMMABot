import { View } from 'react-native';

import { Card, Icon, InfoNote, Screen, Text } from '@/components/ui';
import { colors, spacing } from '@/theme';

export const PRIVACY_SECTIONS: { icon: string; title: string; body: string[] }[] = [
  {
    icon: 'database',
    title: 'What information we collect',
    body: [
      'Account details: your name, university email, and optionally your student ID, programme and phone number.',
      'Wellbeing information you choose to enter: mood entries, check-in answers, journal entries and counselling requests.',
      'AI conversations: the messages you send to UMMABot and its replies (only if chat history is turned on).',
      'Basic technical information needed to keep the service secure, such as sign-in times. We do not collect location, contacts or advertising identifiers.',
    ],
  },
  {
    icon: 'target',
    title: 'Why we collect it',
    body: [
      'To provide the features you use — conversations, tracking, exercises and counselling referrals.',
      'To keep you safe: messages are checked by a safety system so crisis support can be offered quickly.',
      'To improve university wellbeing services using anonymous, aggregated statistics only.',
    ],
  },
  {
    icon: 'hard-drive',
    title: 'What is stored, and for how long',
    body: [
      'Data is stored in a secure database hosted by Supabase, encrypted in transit (TLS) and at rest.',
      'You can set conversations to delete automatically after 30 or 90 days, or turn off chat history entirely.',
      'Inactive accounts are reviewed according to the university retention policy. Deleting your account permanently removes your personal data.',
    ],
  },
  {
    icon: 'cpu',
    title: 'How AI processing works',
    body: [
      'When you send a message, it travels securely to a UMMABot server function. A safety check runs first, then the message is sent to Google Gemini to generate a supportive reply.',
      'Only the current conversation and your chosen AI preferences are used. Your name, email and student ID are never sent to the AI provider.',
      'The university\'s agreement with the AI provider prohibits using your conversations to train their models. API keys are held only on the server.',
      'UMMABot cannot diagnose or treat any condition and is not a substitute for professional care.',
    ],
  },
  {
    icon: 'users',
    title: 'Who can access your information',
    body: [
      'You: everything you have entered.',
      'Counsellors: only counselling requests you submit, once a counsellor accepts or is assigned to them. Check-in summaries are shared only if you turn on sharing.',
      'Administrators: account details and anonymised statistics. Administrators cannot read your AI conversations, journal or mood notes.',
      'All access by staff is controlled by database security rules and is recorded in an audit log.',
    ],
  },
  {
    icon: 'share-2',
    title: 'When information may be shared',
    body: [
      'We never sell your data or use it for advertising.',
      'Counselling staff may need to act, in line with professional and legal duties, if there is a serious and immediate risk to your life or someone else\'s. They will explain this at your first session.',
      'Information may be disclosed where required by Kenyan law, including the Data Protection Act, 2019.',
    ],
  },
  {
    icon: 'sliders',
    title: 'Managing your data',
    body: [
      'Profile → Privacy settings: control chat history, sharing with counsellors and anonymous analytics.',
      'Profile → Data management: export a copy of your data or delete all conversations.',
      'Account deletion requests are handled by the university data protection office, which verifies your identity before permanently removing your data.',
      'Questions or requests can be sent to the university data protection contact listed in Help & Support.',
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <Screen header="Privacy & data">
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">Your privacy at UMMABot</Text>
        <Text variant="secondary" color="textSecondary">
          A plain-language summary of how your information is handled. Last updated 1 October 2026.
        </Text>
      </View>
      <InfoNote icon="shield" tone="primary">
        Your conversations, journal and mood notes are private to you. Administrators cannot read them.
      </InfoNote>
      {PRIVACY_SECTIONS.map((s) => (
        <Card key={s.title} style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Icon name={s.icon} size={18} color={colors.primary} />
            <Text variant="subheading" style={{ flex: 1 }}>
              {s.title}
            </Text>
          </View>
          {s.body.map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Text variant="secondary" color="textMuted">
                •
              </Text>
              <Text variant="secondary" color="textSecondary" style={{ flex: 1 }}>
                {p}
              </Text>
            </View>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
