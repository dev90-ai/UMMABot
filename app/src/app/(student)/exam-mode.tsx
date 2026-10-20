import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  ActionSheet,
  Button,
  Card,
  combineDateTime,
  DateChips,
  EmptyState,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListItem,
  Row,
  Screen,
  Section,
  SkeletonCard,
  Text,
  TimeChips,
  ToggleItem,
} from '@/components/ui';
import { useExams } from '@/hooks/queries';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { countdown, formatDateTime, toLocalDateString } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useAuth, useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { Exam } from '@/types/domain';

/** Exam Mode: countdowns, exam reminders, study breaks and exam-stress tools in one place. */
export default function ExamMode() {
  const profile = useProfile();
  const { setProfile } = useAuth();
  const exams = useExams();
  const [editing, setEditing] = useState<Exam | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>('09:00');
  const [location, setLocation] = useState('');
  const n = profile.preferences.notifications;

  const upcoming = (exams.data ?? []).filter((e) => !countdown(e.examAt).past);
  const next = upcoming[0];

  const open = (e: Exam | 'new') => {
    setEditing(e);
    if (e === 'new') {
      setTitle('');
      setDate(null);
      setTime('09:00');
      setLocation('');
    } else {
      const d = new Date(e.examAt);
      setTitle(e.title);
      setDate(toLocalDateString(d));
      setTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      setLocation(e.location ?? '');
    }
  };

  const save = useMutation(async () => {
    if (!date || !time) return toast.info('Choose the exam date and time.');
    await api.wellness.saveExam({ id: editing && editing !== 'new' ? editing.id : undefined, title, examAt: combineDateTime(date, time), location: location.trim() || null });
    invalidate('exams');
    setEditing(null);
    toast.success('Exam saved');
  });

  const remove = (e: Exam) =>
    Alert.alert('Remove exam?', e.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await api.wellness.deleteExam(e.id);
          invalidate('exams');
        },
      },
    ]);

  const setPref = async (patch: Partial<typeof n>) => {
    try {
      setProfile(await api.profile.updatePreferences({ notifications: patch }));
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen header="Exam mode" onRefresh={exams.refetch} refreshing={exams.refreshing}>
      {next ? (
        <View style={styles.hero}>
          <Text variant="overline" style={{ color: 'rgba(255,255,255,0.75)' }}>
            Next exam
          </Text>
          <Text variant="title" color="textInverse">
            {next.title}
          </Text>
          <Row gap={spacing.sm}>
            <Text style={styles.big}>{countdown(next.examAt).days}</Text>
            <Text variant="subheading" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {countdown(next.examAt).days === 1 ? 'day to go' : 'days to go'}
            </Text>
          </Row>
          <Text variant="caption" style={{ color: 'rgba(255,255,255,0.75)' }}>
            {formatDateTime(next.examAt)}
            {next.location ? ` · ${next.location}` : ''}
          </Text>
        </View>
      ) : null}

      <Section title="My exams" action="Add exam" onAction={() => open('new')}>
        {exams.loading ? (
          <SkeletonCard />
        ) : !upcoming.length ? (
          <EmptyState icon="calendar" title="No exams added" description="Add your exams to see a countdown and get gentle reminders." actionLabel="Add an exam" onAction={() => open('new')} />
        ) : (
          <View style={styles.list}>
            {upcoming.map((e, i) => (
              <Pressable
                key={e.id}
                onPress={() => open(e)}
                onLongPress={() => remove(e)}
                accessibilityRole="button"
                accessibilityLabel={`${e.title}, ${countdown(e.examAt).label}`}
                accessibilityHint="Opens the exam to edit. Long press to remove."
                style={({ pressed }) => [styles.row, i < upcoming.length - 1 && styles.border, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <View style={styles.countBox}>
                  <Text variant="heading" color="primary">
                    {countdown(e.examAt).days}
                  </Text>
                  <Text variant="caption" color="primary">
                    {countdown(e.examAt).days === 1 ? 'day' : 'days'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium">{e.title}</Text>
                  <Text variant="caption" color="textMuted">
                    {formatDateTime(e.examAt)}
                    {e.location ? ` · ${e.location}` : ''}
                  </Text>
                </View>
                <IconButton icon="trash-2" label={`Remove ${e.title}`} color={colors.textMuted} size={18} onPress={() => remove(e)} />
              </Pressable>
            ))}
          </View>
        )}
      </Section>

      <Section title="Study tools">
        <ListGroup>
          <ListItem icon="clock" title="Focus timer" subtitle="Pomodoro blocks with proper breaks" onPress={() => router.push('/focus')} />
          <ListItem icon="clipboard" title="Academic-stress check" subtitle="2-minute check-in with recommendations" onPress={() => router.push('/checkin/academic')} />
          <ListItem icon="wind" title="Pre-exam calm" subtitle="3-minute routine before you go in" onPress={() => router.push('/exercise/ex-exam-calm')} />
          <ListItem icon="book-open" title="Managing exam stress" subtitle="Revision planning and exam-day tips" onPress={() => router.push('/resource/res-exam-stress')} />
          <ListItem icon="calendar" title="Balancing study and rest" subtitle="Time-management guidance" onPress={() => router.push('/resource/res-time-management')} last />
        </ListGroup>
      </Section>

      <Section title="Reminders">
        <ListGroup>
          <ToggleItem icon="bell" title="Exam reminders" subtitle="The evening before and 2 hours before each exam" value={n.examReminders} onValueChange={(v) => setPref({ examReminders: v })} />
          <ToggleItem icon="coffee" title="Study-break reminders" subtitle="Notify me when each focus block ends" value={n.studyBreakReminders} onValueChange={(v) => setPref({ studyBreakReminders: v })} last />
        </ListGroup>
      </Section>

      <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
        <Row gap={spacing.sm}>
          <Icon name="heart" size={16} color={colors.primary} />
          <Text variant="label">Feeling overwhelmed by exams?</Text>
        </Row>
        <Text variant="secondary" color="textSecondary">
          Talking it through can help. Chat with UMMABot or book a session with a counsellor.
        </Text>
        <Row>
          <View style={{ flex: 1 }}>
            <Button title="Chat" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/conversation/[id]', params: { id: 'new', prompt: 'I am feeling stressed about my exams.', topic: 'academic_stress' } })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Book counsellor" size="sm" variant="outline" onPress={() => router.push('/counselling/request')} />
          </View>
        </Row>
      </Card>

      <ActionSheet visible={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add exam' : 'Edit exam'}>
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Input label="Exam / course" placeholder="e.g. Database Systems (BIT 2201)" value={title} onChangeText={setTitle} maxLength={80} error={save.error?.fieldErrors?.title} />
          <DateChips label="Date" value={date} onChange={setDate} days={120} />
          <TimeChips label="Start time" value={time} onChange={setTime} from="07:00" to="18:00" stepMin={30} />
          <Input label="Venue (optional)" placeholder="e.g. Exam Hall A" value={location} onChangeText={setLocation} maxLength={80} />
          <Button title="Save exam" onPress={() => save.mutate()} loading={save.loading} disabled={!title.trim() || !date || !time} />
        </View>
      </ActionSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.brand, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.xs },
  big: { fontFamily: 'Inter_700Bold', fontSize: 44, lineHeight: 50, color: colors.textInverse },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.xs, paddingVertical: spacing.md },
  border: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  countBox: { width: 54, height: 54, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
