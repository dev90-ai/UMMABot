import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, InfoNote, Input, ListGroup, Row, Screen, Section, SkeletonCard, Text, ToggleItem } from '@/components/ui';
import { config } from '@/config';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { AdminSettings } from '@/types/domain';

type SectionKey = 'support' | 'ai' | 'notifications' | 'privacy' | 'app' | 'crisis' | 'booking';
const TITLES: Record<SectionKey, string> = {
  support: 'University support contacts',
  ai: 'AI configuration',
  notifications: 'Notification configuration',
  privacy: 'Privacy information',
  app: 'App information',
  crisis: 'Crisis message',
  booking: 'Booking rules',
};

export default function AppSettings() {
  const { section = 'ai' } = useLocalSearchParams<{ section?: SectionKey }>();
  const q = useQuery('adminSettings', () => api.admin.getSettings(), { refetchOnFocus: false });
  const [s, setS] = useState<AdminSettings | null>(null);

  useEffect(() => {
    if (q.data) setS(q.data);
  }, [q.data]);

  const save = useMutation(async () => {
    if (!s) return;
    const { updatedAt: _u, appVersion: _v, ...rest } = s;
    await api.admin.updateSettings(rest);
    invalidate('adminSettings', 'settings');
    toast.success('Settings saved');
  });
  const fe = save.error?.fieldErrors ?? {};
  const set = <K extends keyof AdminSettings>(k: K, v: AdminSettings[K]) => setS((x) => (x ? { ...x, [k]: v } : x));

  if (!s) {
    return (
      <Screen header={TITLES[section]}>
        <SkeletonCard lines={5} />
      </Screen>
    );
  }

  return (
    <Screen header={TITLES[section]} keyboard footer={section !== 'app' ? <Button title="Save changes" onPress={() => save.mutate()} loading={save.loading} /> : undefined}>
      {section === 'support' ? (
        <Section title="Counselling office">
          <Input label="Support email" value={s.universitySupportEmail} onChangeText={(v) => set('universitySupportEmail', v)} error={fe.universitySupportEmail} autoCapitalize="none" keyboardType="email-address" />
          <Input label="Support phone" value={s.universitySupportPhone} onChangeText={(v) => set('universitySupportPhone', v)} error={fe.universitySupportPhone} keyboardType="phone-pad" />
          <Input label="Office location" value={s.counsellingOfficeLocation} onChangeText={(v) => set('counsellingOfficeLocation', v)} error={fe.counsellingOfficeLocation} maxLength={120} />
          <InfoNote icon="info">Crisis and emergency numbers are managed separately under Emergency contacts.</InfoNote>
        </Section>
      ) : null}

      {section === 'ai' ? (
        <>
          <ListGroup>
            <ToggleItem
              icon="power"
              title="Enable UMMABot chat"
              subtitle="When off, students can still use resources, exercises and counselling."
              value={s.aiEnabled}
              onValueChange={(v) => set('aiEnabled', v)}
              last
            />
          </ListGroup>
          <Input label="Gemini model" value={s.aiModel} onChangeText={(v) => set('aiModel', v)} error={fe.aiModel} autoCapitalize="none" hint="Used by the chat Edge Function. The API key is stored only as a server secret." />
          <Input
            label="Messages per student per hour"
            value={String(s.maxMessagesPerHour)}
            onChangeText={(v) => set('maxMessagesPerHour', Number(v.replace(/\D/g, '')) || 0)}
            error={fe.maxMessagesPerHour}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Input label="AI disclaimer shown to students" value={s.aiDisclaimer} onChangeText={(v) => set('aiDisclaimer', v)} error={fe.aiDisclaimer} multiline maxLength={400} showCount style={{ minHeight: 100 }} />
          <InfoNote icon="shield">Safety rules (crisis detection and escalation) are always on and cannot be disabled.</InfoNote>
        </>
      ) : null}

      {section === 'notifications' ? (
        <>
          <ListGroup>
            <ToggleItem icon="bell" title="Allow reminders" subtitle="Master switch for all reminders" value={s.notificationsEnabled} onValueChange={(v) => set('notificationsEnabled', v)} last />
          </ListGroup>
          <Input
            label="Default check-in reminder time"
            value={s.defaultCheckinReminderTime}
            onChangeText={(v) => set('defaultCheckinReminderTime', v)}
            error={fe.defaultCheckinReminderTime}
            hint="24-hour format, e.g. 19:00. Students can change their own time."
            maxLength={5}
          />
        </>
      ) : null}

      {section === 'privacy' ? (
        <>
          <Input label="Data protection contact email" value={s.privacyContactEmail} onChangeText={(v) => set('privacyContactEmail', v)} error={fe.privacyContactEmail} autoCapitalize="none" keyboardType="email-address" />
          <Input
            label="Data retention for inactive accounts (days)"
            value={String(s.dataRetentionDays)}
            onChangeText={(v) => set('dataRetentionDays', Number(v.replace(/\D/g, '')) || 0)}
            error={fe.dataRetentionDays}
            keyboardType="number-pad"
            maxLength={4}
          />
          <InfoNote icon="info">Students are informed of these values in the in-app privacy information.</InfoNote>
        </>
      ) : null}

      {section === 'crisis' ? (
        <>
          <InfoNote icon="alert-triangle" tone="danger">
            Shown word-for-word when a crisis is detected in chat or peer support. The AI never writes this message. Changes apply immediately.
          </InfoNote>
          <Input
            label="English"
            value={s.crisisMessageEn}
            onChangeText={(v) => set('crisisMessageEn', v)}
            error={fe.crisisMessageEn}
            multiline
            maxLength={1500}
            showCount
            style={{ minHeight: 140 }}
          />
          <Input
            label="Somali"
            value={s.crisisMessageSo}
            onChangeText={(v) => set('crisisMessageSo', v)}
            error={fe.crisisMessageSo}
            multiline
            maxLength={1500}
            showCount
            style={{ minHeight: 140 }}
            hint="Must be reviewed by a qualified Somali-speaking mental-health professional before launch."
          />
        </>
      ) : null}

      {section === 'booking' ? (
        <>
          <Section title="Session length">
            <Row gap={spacing.sm}>
              {[30, 45, 60].map((m) => (
                <Chip key={m} label={`${m} min`} selected={s.bookingSlotMinutes === m} onPress={() => set('bookingSlotMinutes', m)} />
              ))}
            </Row>
          </Section>
          <Input
            label="Maximum upcoming bookings per student"
            value={String(s.maxActiveBookingsPerStudent)}
            onChangeText={(v) => set('maxActiveBookingsPerStudent', Number(v.replace(/D/g, '')) || 0)}
            error={fe.maxActiveBookingsPerStudent}
            keyboardType="number-pad"
            maxLength={1}
            hint="Prevents one student from holding many slots. Crisis support is never limited."
          />
          <InfoNote icon="info">Counsellors set their own weekly hours and blocked times. Students can book up to 3 weeks ahead.</InfoNote>
        </>
      ) : null}

      {section === 'app' ? (
        <Card style={{ gap: spacing.sm }}>
          {[
            ['App version', config.appVersion],
            ['Backend', config.apiMode === 'supabase' ? 'Supabase' : 'Mock API (demo data)'],
            ['Settings last updated', formatDateTime(s.updatedAt)],
          ].map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="secondary" color="textSecondary">
                {k}
              </Text>
              <Text variant="secondary">{v}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
