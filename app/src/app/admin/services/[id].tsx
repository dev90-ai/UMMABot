import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, Chip, IconButton, Input, ListGroup, Screen, Text, ToggleItem } from '@/components/ui';
import { SUPPORT_CATEGORY_LABEL } from '@/data/wellbeingExtras';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { SupportService } from '@/types/domain';

const CATEGORIES = Object.keys(SUPPORT_CATEGORY_LABEL) as SupportService['category'][];

export default function ServiceEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const all = useQuery('adminServices', () => api.admin.listSupportServices());
  const existing = all.data?.find((s) => s.id === id);
  const [category, setCategory] = useState<SupportService['category']>('counselling');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [hours, setHours] = useState('');
  const [sortOrder, setSortOrder] = useState('10');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!existing) return;
    setCategory(existing.category);
    setName(existing.name);
    setDescription(existing.description);
    setPhone(existing.phone ?? '');
    setEmail(existing.email ?? '');
    setLocation(existing.location ?? '');
    setHours(existing.hours ?? '');
    setSortOrder(String(existing.sortOrder));
    setActive(existing.active);
  }, [existing]);

  const save = useMutation(async () => {
    await api.admin.saveSupportService(
      {
        category,
        name,
        description,
        phone: phone.trim() || null,
        email: email.trim() || null,
        location: location.trim() || null,
        hours: hours.trim() || null,
        sortOrder: Number(sortOrder) || 0,
        active,
      },
      isNew ? undefined : id,
    );
    invalidate('adminServices', 'supportServices');
    toast.success('Service saved');
    router.back();
  });
  const fe = save.error?.fieldErrors ?? {};

  const remove = () =>
    Alert.alert('Delete service?', 'It will be removed from the student support directory.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.admin.deleteSupportService(id);
            invalidate('adminServices', 'supportServices');
            router.back();
          } catch (err) {
            toast.error(toAppError(err).message);
          }
        },
      },
    ]);

  return (
    <Screen
      header={isNew ? 'New service' : 'Edit service'}
      headerRight={!isNew ? <IconButton icon="trash-2" label="Delete service" color={colors.danger} onPress={remove} /> : null}
      keyboard
      footer={<Button title="Save service" onPress={() => save.mutate()} loading={save.loading} />}
    >
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Category
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={SUPPORT_CATEGORY_LABEL[c]} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>
      </View>
      <Input label="Name" value={name} onChangeText={setName} error={fe.name} maxLength={100} />
      <Input label="Description" value={description} onChangeText={setDescription} error={fe.description} maxLength={300} multiline showCount />
      <Input label="Phone (optional)" value={phone} onChangeText={setPhone} error={fe.phone} keyboardType="phone-pad" maxLength={20} />
      <Input label="Email (optional)" value={email} onChangeText={setEmail} error={fe.email} keyboardType="email-address" autoCapitalize="none" maxLength={120} />
      <Input label="Location (optional)" value={location} onChangeText={setLocation} error={fe.location} maxLength={120} />
      <Input label="Hours (optional)" value={hours} onChangeText={setHours} error={fe.hours} maxLength={80} hint="e.g. Mon–Fri, 8:00 AM – 5:00 PM" />
      <Input label="Display order" value={sortOrder} onChangeText={(v) => setSortOrder(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} />
      <ListGroup>
        <ToggleItem title="Show to students" value={active} onValueChange={setActive} last />
      </ListGroup>
    </Screen>
  );
}
