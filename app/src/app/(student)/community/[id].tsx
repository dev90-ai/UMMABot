import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ActionSheet, Badge, Card, EmptyState, Icon, IconButton, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { PEER_TOPIC_LABEL, REPORT_REASONS } from '@/data/wellbeingExtras';
import { invalidate, useMutation, useQuery } from '@/hooks/useQuery';
import { formatMessageTime } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, fonts, radius, spacing } from '@/theme';

/** A post with its anonymous replies. */
export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(`peerPost:${id}`, () => api.peer.getPost(id), { staleMs: 10_000 });
  const [reply, setReply] = useState('');
  const [reporting, setReporting] = useState<{ type: 'post' | 'comment'; id: string } | null>(null);

  const send = useMutation(async () => {
    const r = await api.peer.createComment(id, reply);
    setReply('');
    invalidate('peerPost', 'peerPosts');
    if (r.showCrisisSupport) {
      Alert.alert('We are here for you', r.message, [
        { text: 'Get support now', onPress: () => router.push('/crisis') },
        { text: 'Close', style: 'cancel' },
      ]);
    } else if (r.status !== 'published') {
      toast.info(r.message);
    }
  });

  const report = async (reason: string) => {
    if (!reporting) return;
    try {
      await api.peer.report(reporting.type, reporting.id, reason);
      toast.success('Thanks — a moderator will review this.');
      invalidate('peerPost', 'peerPosts');
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setReporting(null);
    }
  };

  const removeOwn = (type: 'post' | 'comment', itemId: string) =>
    Alert.alert(type === 'post' ? 'Delete your post?' : 'Delete your reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.peer.deleteOwn(type, itemId);
            invalidate('peerPost', 'peerPosts');
            if (type === 'post') router.back();
          } catch (err) {
            toast.error(toAppError(err).message);
          }
        },
      },
    ]);

  if (q.loading) {
    return (
      <Screen header="Post">
        <SkeletonCard lines={5} />
      </Screen>
    );
  }
  if (!q.data) {
    return (
      <Screen header="Post">
        <EmptyState icon="eye-off" title="This post is not available" description={q.error?.message} />
      </Screen>
    );
  }
  const { post, comments } = q.data;

  return (
    <Screen
      header={PEER_TOPIC_LABEL[post.topic]}
      keyboard
      onRefresh={q.refetch}
      refreshing={q.refreshing}
      headerRight={
        post.isMine ? (
          <IconButton icon="trash-2" label="Delete your post" color={colors.danger} onPress={() => removeOwn('post', post.id)} />
        ) : (
          <IconButton icon="flag" label="Report post" onPress={() => setReporting({ type: 'post', id: post.id })} />
        )
      }
      footer={
        post.status === 'published' ? (
          <View style={styles.composer}>
            <TextInput
              value={reply}
              onChangeText={setReply}
              placeholder="Reply kindly and anonymously…"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={800}
              style={styles.input}
              accessibilityLabel="Reply"
            />
            <Pressable
              onPress={() => send.mutate()}
              disabled={reply.trim().length < 2 || send.loading}
              accessibilityRole="button"
              accessibilityLabel="Send reply"
              style={[styles.send, (reply.trim().length < 2 || send.loading) && { opacity: 0.4 }]}
            >
              <Icon name="arrow-up" size={20} color={colors.textInverse} />
            </Pressable>
          </View>
        ) : undefined
      }
    >
      <Card style={{ gap: spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="label">{post.isMine ? `${post.alias} (you)` : post.alias}</Text>
          {post.status === 'pending_review' ? <Badge label="Awaiting review" tone="warning" /> : null}
        </Row>
        <Text variant="body">{post.body}</Text>
        <Text variant="caption" color="textMuted">
          {formatMessageTime(post.createdAt)}
        </Text>
      </Card>

      <Text variant="overline" color="textMuted">
        {comments.length} {comments.length === 1 ? 'reply' : 'replies'}
      </Text>
      {comments.map((c) => (
        <View key={c.id} style={styles.comment}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label" color={c.alias === 'Original poster' ? 'primary' : 'text'}>
              {c.isMine ? `${c.alias} (you)` : c.alias}
            </Text>
            <Row gap={spacing.sm}>
              {c.status === 'pending_review' ? <Badge label="Awaiting review" tone="warning" /> : null}
              <Pressable
                onPress={() => (c.isMine ? removeOwn('comment', c.id) : setReporting({ type: 'comment', id: c.id }))}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={c.isMine ? 'Delete your reply' : 'Report reply'}
              >
                <Icon name={c.isMine ? 'trash-2' : 'flag'} size={14} color={colors.textMuted} />
              </Pressable>
            </Row>
          </Row>
          <Text variant="secondary">{c.body}</Text>
          <Text variant="caption" color="textMuted">
            {formatMessageTime(c.createdAt)}
          </Text>
        </View>
      ))}

      <ActionSheet
        visible={!!reporting}
        onClose={() => setReporting(null)}
        title="Why are you reporting this?"
        actions={REPORT_REASONS.map((r) => ({ label: r, onPress: () => void report(r) }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  comment: { gap: 4, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
