import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { InfoNote, ListGroup, Screen, Section, Text, ToggleItem } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useAuth, useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { ensureNotificationPermission, notificationsSupported } from '@/services/localNotifications';
import { colors, radius, spacing } from '@/theme';
import type { NotificationPreferences } from '@/types/domain';

const TIMES = ['07:00', '08:00', '10:00', '12:00', '13:00', '15:00', '17:00', '19:00', '20:00', '21:00', '22:00'];

export default function NotificationSettingsScreen() {
  const profile = useProfile();
  const { setProfile } = useAuth();
  const [prefs, setPrefs] = useState(profile.preferences.notifications);
  const isStudent = profile.role === 'student';

  const update = async (patch: Partial<NotificationPreferences>) => {
    const turningOn = Object.values(patch).some((v) => v === true);
    if (turningOn && notificationsSupported() && !(await ensureNotificationPermission())) {
      toast.info('Allow notifications for UMMABot in your device settings to receive reminders.');
    }
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      setProfile(await api.profile.updatePreferences({ notifications: patch }));
    } catch (err) {
      setPrefs(prefs);
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen header="Notifications">
      {!notificationsSupported() ? (
        <InfoNote icon="info" tone="warning">
          Reminders aren't available in Expo Go on Android. Your choices are saved and will work in the installed UMMABot app.
        </InfoNote>
      ) : null}
      <InfoNote icon="eye-off">Notifications never include personal or wellbeing details, so nothing sensitive appears on your lock screen.</InfoNote>
      <Section title="Counselling">
        <ListGroup>
          <ToggleItem icon="calendar" title="Appointment reminders" subtitle="One hour before each session" value={prefs.appointmentReminders} onValueChange={(v) => update({ appointmentReminders: v })} />
          <ToggleItem icon="inbox" title="Counselling updates" subtitle="When a request is assigned or scheduled" value={prefs.counsellingUpdates} onValueChange={(v) => update({ counsellingUpdates: v })} last />
        </ListGroup>
      </Section>
      {isStudent ? (
        <Section title="Wellbeing">
          <ListGroup>
            <ToggleItem icon="activity" title="Daily check-in reminder" value={prefs.checkinReminders} onValueChange={(v) => update({ checkinReminders: v })} />
            <ToggleItem icon="feather" title="Wellness activity reminder" subtitle="A daily nudge to take a short wellbeing break" value={prefs.recommendations} onValueChange={(v) => update({ recommendations: v })} />
            <ToggleItem icon="info" title="University support information" value={prefs.universityUpdates} onValueChange={(v) => update({ universityUpdates: v })} last />
          </ListGroup>
          {prefs.checkinReminders ? <TimeStrip label="Check-in reminder time" value={prefs.checkinReminderTime} onChange={(t) => update({ checkinReminderTime: t })} /> : null}
          {prefs.recommendations ? (
            <TimeStrip label="Wellness activity reminder time" value={prefs.wellnessReminderTime} onChange={(t) => update({ wellnessReminderTime: t })} />
          ) : null}
        </Section>
      ) : null}
      {isStudent ? (
        <Section title="Study & exams">
          <ListGroup>
            <ToggleItem icon="book-open" title="Exam reminders" subtitle="The evening before and 2 hours before each exam" value={prefs.examReminders} onValueChange={(v) => update({ examReminders: v })} />
            <ToggleItem icon="coffee" title="Study break reminders" subtitle="Alerts when a focus session ends" value={prefs.studyBreakReminders} onValueChange={(v) => update({ studyBreakReminders: v })} last />
          </ListGroup>
        </Section>
      ) : null}
    </Screen>
  );
}

function TimeStrip({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {TIMES.map((t) => {
          const on = value === t;
          return (
            <Pressable
              key={t}
              onPress={() => onChange(t)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label} ${t}`}
              style={{
                paddingHorizontal: spacing.lg,
                height: 40,
                justifyContent: 'center',
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: on ? colors.primary : colors.border,
                backgroundColor: on ? colors.primary : colors.surface,
              }}
            >
              <Text variant="label" color={on ? 'textInverse' : 'text'}>
                {t}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
