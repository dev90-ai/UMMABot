import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { Button, Chip, IconButton, Input, Row, Screen, Segmented, SkeletonCard, Text } from '@/components/ui';
import { RESOURCE_CATEGORIES } from '@/data/resources';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { ResourceCategory } from '@/types/domain';

export default function ResourceEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const all = useQuery('adminResources', () => api.admin.listResources());
  const existing = isNew ? undefined : all.data?.find((r) => r.id === id);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('mental_health');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [actions, setActions] = useState('');
  const [related, setRelated] = useState<string[]>([]);
  const [readMinutes, setReadMinutes] = useState('3');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setCategory(existing.category);
    setSummary(existing.summary);
    setBody(existing.body);
    setActions(existing.recommendedActions.join('\n'));
    setRelated(existing.relatedIds);
    setReadMinutes(String(existing.readMinutes));
    setStatus(existing.status);
  }, [existing]);

  const save = useMutation(async () => {
    await api.admin.saveResource(
      {
        title,
        category,
        summary,
        body,
        recommendedActions: actions.split('\n').map((a) => a.trim()),
        relatedIds: related,
        readMinutes: Math.max(1, Number(readMinutes) || 1),
        status,
      },
      isNew ? undefined : id,
    );
    invalidate('adminResources', 'resources', 'resource');
    toast.success(status === 'published' ? 'Resource published' : 'Draft saved');
    router.back();
  });
  const fe = save.error?.fieldErrors ?? {};

  const remove = () =>
    Alert.alert('Delete resource?', 'Students will no longer be able to view this resource.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await api.admin.deleteResource(id);
          invalidate('adminResources', 'resources');
          toast.success('Resource deleted');
          router.back();
        },
      },
    ]);

  if (!isNew && all.loading) {
    return (
      <Screen header="Edit resource">
        <SkeletonCard lines={6} />
      </Screen>
    );
  }

  return (
    <Screen
      header={isNew ? 'New resource' : 'Edit resource'}
      headerRight={!isNew ? <IconButton icon="trash-2" label="Delete resource" color={colors.danger} onPress={remove} /> : null}
      keyboard
      footer={<Button title={status === 'published' ? 'Save and publish' : 'Save draft'} onPress={() => save.mutate()} loading={save.loading} />}
    >
      <Input label="Title" value={title} onChangeText={setTitle} error={fe.title} maxLength={120} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Category
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
          {RESOURCE_CATEGORIES.map((c) => (
            <Chip key={c.key} label={c.label} selected={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </ScrollView>
      </View>
      <Input label="Short description" value={summary} onChangeText={setSummary} error={fe.summary} multiline maxLength={240} showCount style={{ minHeight: 70 }} />
      <Input
        label="Detailed information"
        value={body}
        onChangeText={setBody}
        error={fe.body}
        multiline
        maxLength={12000}
        showCount
        hint="Separate paragraphs with a blank line."
        style={{ minHeight: 200 }}
      />
      <Input label="Recommended actions" value={actions} onChangeText={setActions} multiline hint="One action per line." style={{ minHeight: 90 }} maxLength={2000} />
      <Input label="Reading time (minutes)" value={readMinutes} onChangeText={(v) => setReadMinutes(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} error={fe.readMinutes} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Related resources
        </Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {(all.data ?? [])
            .filter((r) => r.id !== id)
            .map((r) => (
              <Chip
                key={r.id}
                label={r.title}
                selected={related.includes(r.id)}
                onPress={() => setRelated((x) => (x.includes(r.id) ? x.filter((y) => y !== r.id) : x.length < 6 ? [...x, r.id] : x))}
              />
            ))}
        </Row>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textSecondary">
          Visibility
        </Text>
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: 'draft', label: 'Draft' },
            { value: 'published', label: 'Published' },
          ]}
        />
      </View>
    </Screen>
  );
}
