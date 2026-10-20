import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionSheet, Badge, Button, EmptyState, ErrorState, IconButton, Input, Screen, SkeletonCard, Text } from '@/components/ui';
import { useChatSessions } from '@/hooks/queries';
import { invalidate } from '@/hooks/useQuery';
import { formatRelativeDay } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { ChatSession } from '@/types/domain';

export default function History() {
  const sessions = useChatSessions();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<ChatSession | null>(null);
  const [renaming, setRenaming] = useState<ChatSession | null>(null);
  const [name, setName] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = sessions.data ?? [];
    return q ? list.filter((s) => s.title.toLowerCase().includes(q) || s.lastMessagePreview?.toLowerCase().includes(q)) : list;
  }, [sessions.data, query]);

  const remove = (s: ChatSession) =>
    Alert.alert('Delete conversation?', `"${s.title}" will be permanently deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await api.chat.deleteSession(s.id);
          invalidate('chatSessions');
          toast.success('Conversation deleted');
        },
      },
    ]);

  const removeAll = () =>
    Alert.alert('Delete all conversations?', 'Every conversation will be permanently deleted. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: async () => {
          await api.chat.deleteAllSessions();
          invalidate('chatSessions');
          toast.success('All conversations deleted');
        },
      },
    ]);

  const saveName = async () => {
    if (!renaming) return;
    try {
      await api.chat.renameSession(renaming.id, name);
      invalidate('chatSessions');
      setRenaming(null);
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen
      header="Conversation history"
      headerRight={sessions.data?.length ? <IconButton icon="trash-2" label="Delete all conversations" onPress={removeAll} color={colors.danger} /> : null}
      onRefresh={sessions.refetch}
      refreshing={sessions.refreshing}
    >
      <Input icon="search" placeholder="Search conversations" value={query} onChangeText={setQuery} returnKeyType="search" maxLength={60} />

      {sessions.loading ? (
        <SkeletonCard lines={4} />
      ) : sessions.error ? (
        <ErrorState message={sessions.error.message} onRetry={sessions.refetch} />
      ) : !filtered.length ? (
        <EmptyState
          icon="message-square"
          title={query ? 'No matching conversations' : 'No conversations yet'}
          description={query ? 'Try a different search.' : 'Start a conversation with UMMABot from the Chat tab.'}
          actionLabel={query ? undefined : 'Start a conversation'}
          onAction={() => router.push({ pathname: '/conversation/[id]', params: { id: 'new' } })}
        />
      ) : (
        <View style={styles.list}>
          {filtered.map((s, i) => (
            <Pressable
              key={s.id}
              onPress={() => router.push(`/conversation/${s.id}`)}
              onLongPress={() => setActive(s)}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}, ${formatRelativeDay(s.updatedAt)}`}
              accessibilityHint="Opens the conversation. Long press for more options."
              style={({ pressed }) => [styles.row, i < filtered.length - 1 && styles.border, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {s.title}
                </Text>
                <Text variant="caption" color="textMuted">
                  {formatRelativeDay(s.updatedAt)}
                </Text>
                {s.highestRiskLevel >= 2 ? <Badge label="Support suggested" tone="warning" /> : null}
              </View>
              <IconButton icon="more-horizontal" label={`Options for ${s.title}`} onPress={() => setActive(s)} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      )}

      <ActionSheet
        visible={!!active}
        onClose={() => setActive(null)}
        title={active?.title}
        actions={
          active
            ? [
                { label: 'Open conversation', icon: 'message-circle', onPress: () => router.push(`/conversation/${active.id}`) },
                {
                  label: 'Rename',
                  icon: 'edit-3',
                  onPress: () => {
                    setName(active.title);
                    setRenaming(active);
                  },
                },
                { label: 'Delete', icon: 'trash-2', destructive: true, onPress: () => remove(active) },
              ]
            : []
        }
      />
      <ActionSheet visible={!!renaming} onClose={() => setRenaming(null)} title="Rename conversation">
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Input value={name} onChangeText={setName} maxLength={60} autoFocus />
          <Button title="Save" onPress={saveName} />
        </View>
      </ActionSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.xs, paddingVertical: spacing.md },
  border: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
