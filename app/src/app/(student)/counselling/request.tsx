import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { SlotPicker } from '@/components/counselling/SlotPicker';
import { Avatar, Button, Card, Chip, EmptyState, Icon, IconCircle, InfoNote, Input, Row, Screen, Segmented, Text } from '@/components/ui';
import { MODE_LABEL, REASON_LABEL } from '@/data/labels';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { Appointment, BookableSlot, CounsellingReason, SessionMode } from '@/types/domain';

const REASONS = Object.entries(REASON_LABEL) as [CounsellingReason, string][];

/**
 * Self-service counselling booking: choose a counsellor (or any), a date and a
 * real free slot, then confirm instantly. No manual approval is needed.
 */
export default function BookCounselling() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const counsellors = useQuery('bookableCounsellors', () => api.booking.listCounsellors(), { staleMs: 5 * 60_000 });
  const [counsellorId, setCounsellorId] = useState<string | null>(null);
  const [slot, setSlot] = useState<BookableSlot | null>(null);
  const [hasSlots, setHasSlots] = useState(true);
  const [reason, setReason] = useState<CounsellingReason | null>(null);
  const [mode, setMode] = useState<SessionMode>('in_person');
  const [details, setDetails] = useState('');
  const [booked, setBooked] = useState<Appointment | null>(null);

  const book = useMutation(async () => {
    if (!slot || !reason) return;
    const appt = await api.booking.book({ counsellorId: slot.counsellorId, startsAt: slot.startsAt, reason, mode, details: details.trim() || null });
    invalidate('myAppointments', 'myRequests', 'notifications', 'slots', 'waitlist');
    setBooked(appt);
  });
  // A slot taken by someone else in the meantime → refresh availability and clear the choice.
  useEffect(() => {
    if (book.error?.code === 'conflict') {
      setSlot(null);
      invalidate('slots');
    }
  }, [book.error]);

  const joinWaitlist = useMutation(async () => {
    await api.booking.joinWaitlist({ counsellorId, preferredDate: null, reason: reason ?? 'other' });
    invalidate('waitlist', 'notifications');
    toast.success("You're on the waiting list. We'll notify you when a slot opens.");
    router.replace('/counselling');
  });

  if (booked) {
    return (
      <Screen header="Booking confirmed" onBack={() => router.dismissTo('/home')}>
        <Animated.View entering={FadeIn.duration(350)} style={{ gap: spacing.lg, paddingTop: spacing.lg }}>
          <IconCircle icon="check" size={60} bg={colors.successSoft} fg={colors.success} />
          <Text variant="title">Your session is booked</Text>
          <View style={styles.refBox} accessible accessibilityLabel={`Booking reference ${booked.reference.split('').join(' ')}`}>
            <Text variant="overline" color="textMuted">
              Booking reference
            </Text>
            <Text style={styles.ref} selectable>
              {booked.reference}
            </Text>
          </View>
          <Card style={{ gap: spacing.sm }}>
            {[
              ['calendar', formatDateTime(booked.startsAt)],
              ['clock', `${booked.durationMin} minutes`],
              ['user', booked.counsellorName],
              ['map-pin', `${MODE_LABEL[booked.mode]} · ${booked.location}`],
            ].map(([icon, text]) => (
              <Row key={icon} gap={spacing.sm}>
                <Icon name={icon} size={16} color={colors.textSecondary} />
                <Text variant="secondary" style={{ flex: 1 }}>
                  {text}
                </Text>
              </Row>
            ))}
          </Card>
          <Text variant="secondary" color="textSecondary">
            You'll get a reminder before your session. You can reschedule or cancel from My counselling if your plans change.
          </Text>
          <Button title="View booking" onPress={() => router.replace(`/counselling/${booked.requestId}`)} />
          <Button title="Done" variant="ghost" onPress={() => router.dismissTo('/home')} />
        </Animated.View>
      </Screen>
    );
  }

  return (
    <Screen
      header="Book counselling"
      keyboard
      footer={
        hasSlots ? (
          <Button
            title={slot ? `Confirm · ${formatDateTime(slot.startsAt)}` : 'Choose a time'}
            onPress={() => book.mutate()}
            loading={book.loading}
            disabled={!slot || !reason}
          />
        ) : undefined
      }
    >
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">Talk to a university counsellor</Text>
        <Text variant="secondary" color="textSecondary">
          Free and confidential. Pick a time that suits you — your booking is confirmed instantly.
        </Text>
      </View>
      {from === 'chat' ? (
        <InfoNote icon="info" tone="info">
          Your conversation with UMMABot is not shared with counsellors. Add anything you'd like them to know below.
        </InfoNote>
      ) : null}

      <View style={styles.field}>
        <Text variant="subheading">Counsellor</Text>
        <Pressable onPress={() => { setCounsellorId(null); setSlot(null); }} accessibilityRole="radio" accessibilityState={{ selected: counsellorId === null }} style={[styles.counsellor, counsellorId === null && styles.selected]}>
          <IconCircle icon="users" size={40} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium">Any available counsellor</Text>
            <Text variant="caption" color="textMuted">
              Earliest times across the team
            </Text>
          </View>
          {counsellorId === null ? <Icon name="check-circle" size={20} color={colors.primary} /> : null}
        </Pressable>
        {(counsellors.data ?? []).map((c) => (
          <Pressable
            key={c.id}
            onPress={() => { setCounsellorId(c.id); setSlot(null); }}
            accessibilityRole="radio"
            accessibilityState={{ selected: counsellorId === c.id }}
            style={[styles.counsellor, counsellorId === c.id && styles.selected]}
          >
            <Avatar name={c.fullName} size={40} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMedium">{c.fullName}</Text>
              <Text variant="caption" color="textMuted">
                {c.title ?? 'Counsellor'}
              </Text>
            </View>
            {counsellorId === c.id ? <Icon name="check-circle" size={20} color={colors.primary} /> : null}
          </Pressable>
        ))}
      </View>

      <View style={styles.field}>
        <Text variant="subheading">Date & time</Text>
        <SlotPicker counsellorId={counsellorId} value={slot} onChange={setSlot} onAvailability={setHasSlots} />
        {!hasSlots ? (
          <Card tone="warning" elevated={false} style={{ gap: spacing.md }}>
            <EmptyState icon="calendar" title="No free slots right now" description="All counselling slots in the next three weeks are taken. Join the waiting list and we'll notify you as soon as one opens." />
            <Button title="Join the waiting list" icon="bell" onPress={() => joinWaitlist.mutate()} loading={joinWaitlist.loading} />
          </Card>
        ) : (
          <Text variant="caption" color="primary" onPress={() => joinWaitlist.mutate()} accessibilityRole="link">
            Can't find a suitable time? Join the waiting list
          </Text>
        )}
      </View>

      <View style={styles.field}>
        <Text variant="subheading">Reason for support</Text>
        <View style={styles.wrap}>
          {REASONS.map(([k, label]) => (
            <Chip key={k} label={label} selected={reason === k} onPress={() => setReason(k)} />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text variant="subheading">Session type</Text>
        <Segmented value={mode} onChange={setMode} options={(Object.keys(MODE_LABEL) as SessionMode[]).map((k) => ({ value: k, label: MODE_LABEL[k] }))} />
      </View>

      <Input
        label="Anything you'd like the counsellor to know? (optional)"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        showCount
      />
      <InfoNote icon="shield">Only the counselling team can see your booking details. Administrators can see that a booking exists, but not what you write here.</InfoNote>
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  counsellor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  refBox: { alignItems: 'center', gap: 4, paddingVertical: spacing.lg, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.primaryTint },
  ref: { fontFamily: 'Inter_700Bold', fontSize: 30, letterSpacing: 3, color: colors.primary },
});
