import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Icon, InfoNote, Row, Screen, Segmented, Text } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useProfile } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';
import { buildAdminReport, buildCounsellorReport, buildStudentReport } from './builders';
import { downloadReport } from './pdf';

const CONTENTS = {
  student: ['Mood summary and weekly trend', 'Stress and sleep averages', 'Structured check-in results', 'Activities, focus time and goals', 'Appointments and upcoming exams'],
  counsellor: ['Caseload summary', 'Sessions per week and booking reasons', 'Upcoming appointments (short names)', 'Open follow-up tasks'],
  admin: ['Users and service usage', 'Check-ins, bookings and mood trends', 'Most viewed resources', 'Aggregates only — no individual data'],
} as const;

const PRIVACY = {
  student: 'Never includes your journal, chats or mood notes. The PDF is created on your phone; you choose where to save or send it.',
  counsellor: 'Contains limited student information. Store it securely and share only within the counselling team.',
  admin: 'Anonymised aggregates only. Small groups are suppressed so individual students cannot be identified.',
} as const;

/** Download a PDF report for the signed-in role. */
export default function ReportScreen() {
  const profile = useProfile();
  const role = profile.role;
  const [days, setDays] = useState<30 | 90>(30);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const report = role === 'student' ? await buildStudentReport(profile, days) : role === 'counsellor' ? await buildCounsellorReport(profile) : await buildAdminReport();
      await downloadReport(report);
    } catch (err) {
      toast.error(toAppError(err).message || 'Could not create the report. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header="Download report" footer={<Button title="Download PDF report" icon="download" onPress={() => void download()} loading={busy} />}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">{role === 'student' ? 'My wellbeing report' : role === 'counsellor' ? 'Counselling activity report' : 'Service usage report'}</Text>
        <Text variant="secondary" color="textSecondary">
          A branded PDF you can save to your phone, print or share.
        </Text>
      </View>

      {role === 'student' ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textSecondary">
            Period
          </Text>
          <Segmented
            value={String(days)}
            onChange={(v) => setDays(Number(v) as 30 | 90)}
            options={[
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
            ]}
          />
        </View>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <Text variant="subheading">Included</Text>
        {CONTENTS[role].map((c) => (
          <Row key={c} gap={spacing.sm}>
            <Icon name="check" size={16} color={colors.brandGreen} />
            <Text variant="secondary" style={{ flex: 1 }}>
              {c}
            </Text>
          </Row>
        ))}
      </Card>

      <InfoNote icon="shield">{PRIVACY[role]}</InfoNote>
    </Screen>
  );
}
