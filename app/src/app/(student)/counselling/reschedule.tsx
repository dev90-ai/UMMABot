import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { SlotPicker } from '@/components/counselling/SlotPicker';
import { Button, EmptyState, InfoNote, Screen, Text } from '@/components/ui';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import type { BookableSlot } from '@/types/domain';

/** Move an existing booking to another free slot with the same counsellor. */
export default function Reschedule() {
  const { id, counsellorId } = useLocalSearchParams<{ id: string; counsellorId: string }>();
  const [slot, setSlot] = useState<BookableSlot | null>(null);
  const [hasSlots, setHasSlots] = useState(true);

  const save = useMutation(async () => {
    if (!slot) return;
    const appt = await api.booking.reschedule(id, slot.startsAt);
    invalidate('myAppointments', 'myRequests', 'myRequest', 'slots', 'notifications');
    toast.success(`Moved to ${formatDateTime(appt.startsAt)}. Reference ${appt.reference}.`);
    router.back();
  });

  return (
    <Screen
      header="Reschedule"
      footer={hasSlots ? <Button title={slot ? `Move to ${formatDateTime(slot.startsAt)}` : 'Choose a new time'} onPress={() => save.mutate()} loading={save.loading} disabled={!slot} /> : undefined}
    >
      <Text color="textSecondary">Choose a new time with the same counsellor. Your booking reference stays the same.</Text>
      <SlotPicker counsellorId={counsellorId ?? null} value={slot} onChange={setSlot} onAvailability={setHasSlots} />
      {!hasSlots ? (
        <EmptyState icon="calendar" title="No other times available" description="This counsellor has no other free slots in the next three weeks. You can keep your booking, or cancel it and join the waiting list." />
      ) : null}
      <InfoNote icon="info">Your original time is released to other students once you confirm.</InfoNote>
    </Screen>
  );
}
