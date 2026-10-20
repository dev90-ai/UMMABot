import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, IconButton, Input, ListGroup, Screen, Segmented, Text, ToggleItem } from '@/components/ui';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { EmergencyContact } from '@/types/domain';

export default function ContactEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const all = useQuery('adminContacts', () => api.admin.listEmergencyContacts());
  const existing = all.data?.find((c) => c.id === id);
  const [kind, setKind] = useState<EmergencyContact['kind']>('counselling');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [availability, setAvailability] = useState('24 hours');
  const [sortOrder, setSortOrder] = useState('10');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!existing) return;
    setKind(existing.kind);
    setLabel(existing.label);
    setDescription(existing.description);
    setPhone(existing.phone);
    setAvailability(existing.availability);
    setSortOrder(String(existing.sortOrder));
    setActive(existing.active);
  }, [existing]);

  const save = useMutation(async () => {
    await api.admin.saveEmergencyContact({ kind, label, description, phone, availability, sortOrder: Number(sortOrder) || 0, active }, isNew ? undefined : id);
    invalidate('adminContacts');
    toast.success('Contact saved');
    router.back();
  });
  const fe = save.error?.fieldErrors ?? {};

  const remove = () =>
    Alert.alert('Delete contact?', 'It will no longer appear on the crisis-support screen.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.admin.deleteEmergencyContact(id);
            invalidate('adminContacts');
            router.back();
          } catch (err) {
            toast.error(toAppError(err).message);
          }
        },
      },
    ]);

  return (
    <Screen
      header={isNew ? 'New contact' : 'Edit contact'}
      headerRight={!isNew ? <IconButton icon="trash-2" label="Delete contact" color={colors.danger} onPress={remove} /> : null}
      keyboard
      footer={<Button title="Save contact" onPress={() => save.mutate()} loading={save.loading} />}
    >
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Type
        </Text>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'emergency', label: 'Emergency' },
            { value: 'counselling', label: 'Counselling' },
            { value: 'campus', label: 'Campus' },
            { value: 'crisis_line', label: 'Crisis' },
          ]}
        />
      </View>
      <Input label="Name" value={label} onChangeText={setLabel} error={fe.label} maxLength={80} />
      <Input label="Phone number" value={phone} onChangeText={setPhone} error={fe.phone} keyboardType="phone-pad" maxLength={20} />
      <Input label="Description" value={description} onChangeText={setDescription} error={fe.description} maxLength={200} />
      <Input label="Availability" value={availability} onChangeText={setAvailability} error={fe.availability} maxLength={80} hint="e.g. 24 hours, or Mon–Fri 8:00–17:00" />
      <Input label="Display order" value={sortOrder} onChangeText={(v) => setSortOrder(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} />
      <ListGroup>
        <ToggleItem title="Show on crisis screen" value={active} onValueChange={setActive} last />
      </ListGroup>
    </Screen>
  );
}
