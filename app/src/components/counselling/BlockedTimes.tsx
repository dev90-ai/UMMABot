import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ActionSheet, Button, Card, combineDateTime, DateChips, Icon, Input, Row, Section, SkeletonCard, Text, TimeChips } from '@/components/ui';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatDateTime, formatTime } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';

/** One-off unavailable periods (leave, meetings). Booked sessions in the period must be moved first. */
export function BlockedTimes() {
  const q = useQuery('counsellorBlocks', () => api.counsellor.listBlocks(), { staleMs: 30_000 });
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>('09:00');
  const [to, setTo] = useState<string | null>('17:00');
  const [reason, setReason] = useState('');

  const add = useMutation(async () => {
    if (!date || !from || !to) return;
    await api.counsellor.addBlock({ startsAt: combineDateTime(date, from), endsAt: combineDateTime(date, to), reason: reason.trim() || null });
    invalidate('counsellorBlocks', 'slots');
    toast.success('Time blocked — students can no longer book it.');
    setOpen(false);
    setReason('');
  });

  const remove = (id: string) =>
    Alert.alert('Remove this block?', 'The time becomes bookable again within your weekly hours.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.counsellor.removeBlock(id);
            invalidate('counsellorBlocks', 'slots');
          } catch (err) {
            toast.error(toAppError(err).message);
          }
        },
      },
    ]);

  const upcoming = (q.data ?? []).filter((b) => new Date(b.endsAt).getTime() > Date.now());

  return (
    <Section title="Blocked times" action="Block time" onAction={() => setOpen(true)}>
      {q.loading ? (
        <SkeletonCard />
      ) : !upcoming.length ? (
        <Card tone="muted" elevated={false}>
          <Text variant="secondary" color="textSecondary">
            No blocked times. Block a period for leave, training or meetings so students can't book it.
          </Text>
        </Card>
      ) : (
        upcoming.map((b) => (
          <Card key={b.id} style={{ gap: 2 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyMedium">
                  {formatDateTime(b.startsAt)} – {formatTime(b.endsAt)}
                </Text>
                <Text variant="caption" color="textMuted">
                  {b.reason ?? 'Unavailable'}
                </Text>
              </View>
              <Pressable onPress={() => remove(b.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove blocked time">
                <Icon name="trash-2" size={17} color={colors.danger} />
              </Pressable>
            </Row>
          </Card>
        ))
      )}

      <ActionSheet visible={open} onClose={() => setOpen(false)} title="Block time">
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <DateChips label="Date" value={date} onChange={setDate} days={90} />
          <TimeChips label="From" value={from} onChange={setFrom} from="07:00" to="19:00" stepMin={30} />
          <TimeChips label="Until" value={to} onChange={setTo} from="07:30" to="20:00" stepMin={30} />
          <Input label="Reason (optional, private)" placeholder="e.g. Annual leave" value={reason} onChangeText={setReason} maxLength={120} />
          {add.error?.fieldErrors?.endsAt ? (
            <Text variant="caption" color="danger">
              {add.error.fieldErrors.endsAt}
            </Text>
          ) : null}
          <Button title="Block this time" onPress={() => add.mutate()} loading={add.loading} disabled={!date || !from || !to || (from ?? '') >= (to ?? '')} />
        </View>
      </ActionSheet>
    </Section>
  );
}
