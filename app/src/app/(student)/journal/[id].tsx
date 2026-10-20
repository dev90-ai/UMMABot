import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { Button, IconButton, Input, Screen, Text } from '@/components/ui';
import { useJournal } from '@/hooks/queries';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { formatDateTime } from '@/lib/dates';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors } from '@/theme';

export default function JournalEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const journal = useJournal();
  const entry = isNew ? undefined : journal.data?.find((j) => j.id === id);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    if (entry) {
      setTitle(entry.title);
      setBody(entry.body);
    }
  }, [entry]);

  const save = useMutation(async () => {
    await api.wellness.saveJournal({ id: isNew ? undefined : id, title, body });
    if (isNew) void api.wellness.logActivity({ kind: 'journal', refId: null, durationMin: 0 }).then(() => invalidate('activities')).catch(() => undefined);
    invalidate('journal');
    toast.success('Entry saved');
    router.back();
  });

  const remove = () =>
    Alert.alert('Delete entry?', 'This journal entry will be permanently deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await api.wellness.deleteJournal(id);
          invalidate('journal');
          router.back();
        },
      },
    ]);

  return (
    <Screen
      header={isNew ? 'New entry' : 'Edit entry'}
      headerRight={!isNew ? <IconButton icon="trash-2" label="Delete entry" color={colors.danger} onPress={remove} /> : null}
      keyboard
      footer={<Button title="Save entry" onPress={() => save.mutate()} loading={save.loading} disabled={!title.trim() || !body.trim()} />}
    >
      {entry ? (
        <Text variant="caption" color="textMuted">
          Written {formatDateTime(entry.createdAt)}
        </Text>
      ) : null}
      <Input label="Title" value={title} onChangeText={setTitle} maxLength={80} error={save.error?.fieldErrors?.title} placeholder="Give this entry a title" />
      <Input
        label="Your reflection"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={5000}
        showCount
        error={save.error?.fieldErrors?.body}
        placeholder="What's on your mind today?"
        style={{ minHeight: 260 }}
      />
    </Screen>
  );
}
