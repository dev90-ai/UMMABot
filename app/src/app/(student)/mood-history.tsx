import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Icon, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { MOOD_LABEL, SCALE_LABEL } from '@/data/labels';
import { useMoods } from '@/hooks/queries';
import { formatRelativeDay, formatTime } from '@/lib/dates';
import { colors, moodColors, radius, spacing } from '@/theme';
import type { MoodEntry } from '@/types/domain';

/** Every mood check-in with its notes, newest first, grouped by day. */
export default function MoodHistory() {
  const [range, setRange] = useState<'30' | '90'>('30');
  const moods = useMoods(Number(range));
  const [notesOnly, setNotesOnly] = useState(false);

  const days = useMemo(() => {
    const list = [...(moods.data ?? [])].filter((m) => !notesOnly || m.note).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const groups: { day: string; entries: MoodEntry[] }[] = [];
    for (const m of list) {
      const key = m.createdAt.slice(0, 10);
      const g = groups[groups.length - 1];
      if (g && g.day === key) g.entries.push(m);
      else groups.push({ day: key, entries: [m] });
    }
    return groups;
  }, [moods.data, notesOnly]);

  return (
    <Screen header="Mood history" onRefresh={moods.refetch} refreshing={moods.refreshing}>
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: '30', label: 'Last 30 days' },
          { value: '90', label: 'Last 90 days' },
        ]}
      />
      <Segmented
        value={notesOnly ? 'notes' : 'all'}
        onChange={(v) => setNotesOnly(v === 'notes')}
        options={[
          { value: 'all', label: 'All entries' },
          { value: 'notes', label: 'With notes' },
        ]}
      />
      {moods.loading ? (
        <SkeletonCard lines={4} />
      ) : !days.length ? (
        <EmptyState
          icon="activity"
          title={notesOnly ? 'No notes yet' : 'No check-ins yet'}
          description="Your daily check-ins and notes will appear here."
          actionLabel="Log how I feel"
          onAction={() => router.push('/mood')}
        />
      ) : (
        days.map((g) => (
          <View key={g.day} style={{ gap: spacing.sm }}>
            <Text variant="overline" color="textMuted">
              {formatRelativeDay(g.entries[0].createdAt)}
            </Text>
            {g.entries.map((m) => (
              <Card key={m.id} style={{ gap: spacing.sm }} padding={spacing.md}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row gap={spacing.sm}>
                    <View style={[styles.dot, { backgroundColor: moodColors[m.mood] }]} />
                    <Text variant="subheading">{MOOD_LABEL[m.mood]}</Text>
                  </Row>
                  <Text variant="caption" color="textMuted">
                    {formatTime(m.createdAt)}
                  </Text>
                </Row>
                {m.stress || m.sleepQuality ? (
                  <Row gap={spacing.md} style={{ flexWrap: 'wrap' }}>
                    {m.stress ? (
                      <Text variant="caption" color="textSecondary">
                        Stress: {SCALE_LABEL.stress[m.stress]}
                      </Text>
                    ) : null}
                    {m.sleepQuality ? (
                      <Text variant="caption" color="textSecondary">
                        Sleep: {SCALE_LABEL.sleep[m.sleepQuality]}
                      </Text>
                    ) : null}
                  </Row>
                ) : null}
                {m.note ? (
                  <View style={styles.note}>
                    <Icon name="edit-3" size={13} color={colors.textMuted} style={{ marginTop: 3 }} />
                    <Text variant="secondary" style={{ flex: 1 }}>
                      {m.note}
                    </Text>
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        ))
      )}
      <Button title="Log how I feel" icon="plus" variant="secondary" onPress={() => router.push('/mood')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  dot: { width: 12, height: 12, borderRadius: 6 },
  note: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.surfaceMuted, borderRadius: radius.sm + 2, padding: spacing.md },
});
