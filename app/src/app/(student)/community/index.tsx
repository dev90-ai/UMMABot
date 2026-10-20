import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ActionSheet, Badge, Button, Card, Chip, EmptyState, ErrorState, Icon, IconButton, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { PEER_TOPIC_LABEL, PEER_TOPICS, REPORT_REASONS } from '@/data/wellbeingExtras';
import { usePeerPosts } from '@/hooks/queries';
import { invalidate } from '@/hooks/useQuery';
import { formatMessageTime } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { PeerPost, PeerTopic } from '@/types/domain';

/** Anonymous peer-support feed. */
export default function Community() {
  const [topic, setTopic] = useState<PeerTopic | null>(null);
  const posts = usePeerPosts(topic);
  const [reporting, setReporting] = useState<PeerPost | null>(null);

  const report = async (reason: string) => {
    if (!reporting) return;
    try {
      await api.peer.report('post', reporting.id, reason);
      toast.success('Thanks — a moderator will review this post.');
      invalidate('peerPosts');
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setReporting(null);
    }
  };

  return (
    <Screen
      header="Peer support"
      headerRight={<IconButton icon="edit" label="Share anonymously" onPress={() => router.push('/community/new')} />}
      onRefresh={posts.refetch}
      refreshing={posts.refreshing}
    >
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">You're not alone</Text>
        <Text variant="secondary" color="textSecondary">
          Share experiences and encouragement anonymously with other UMMA students. Moderated by the counselling team.
        </Text>
      </View>
      <Button title="Share anonymously" icon="edit-3" onPress={() => router.push('/community/new')} />
      <InfoNote icon="life-buoy" tone="danger">
        If you or someone else is in danger, don't post — use Emergency Support now.
      </InfoNote>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
        <Chip label="All" selected={!topic} onPress={() => setTopic(null)} />
        {PEER_TOPICS.map((t) => (
          <Chip key={t.key} label={t.label} icon={t.icon} selected={topic === t.key} onPress={() => setTopic(t.key)} />
        ))}
      </ScrollView>

      {posts.loading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : posts.error ? (
        <ErrorState message={posts.error.message} onRetry={posts.refetch} />
      ) : !posts.data?.length ? (
        <EmptyState icon="message-square" title="No posts yet" description="Be the first to share — kindly and anonymously." />
      ) : (
        posts.data.map((p) => (
          <Card key={p.id} onPress={() => router.push(`/community/${p.id}`)} accessibilityLabel={`Post by ${p.alias}: ${p.body}`} style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={spacing.sm} style={{ flex: 1 }}>
                <View style={styles.alias}>
                  <Icon name="user" size={14} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{p.isMine ? `${p.alias} (you)` : p.alias}</Text>
                  <Text variant="caption" color="textMuted">
                    {PEER_TOPIC_LABEL[p.topic]} · {formatMessageTime(p.createdAt)}
                  </Text>
                </View>
              </Row>
              {p.status === 'pending_review' ? (
                <Badge label="Awaiting review" tone="warning" />
              ) : (
                <Pressable onPress={() => setReporting(p)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Report post">
                  <Icon name="flag" size={15} color={colors.textMuted} />
                </Pressable>
              )}
            </Row>
            <Text variant="body" numberOfLines={5}>
              {p.body}
            </Text>
            <Row gap={spacing.xs}>
              <Icon name="message-circle" size={14} color={colors.textMuted} />
              <Text variant="caption" color="textMuted">
                {p.commentCount} {p.commentCount === 1 ? 'reply' : 'replies'}
              </Text>
            </Row>
          </Card>
        ))
      )}

      <Text variant="caption" color="primary" align="center" onPress={() => router.push('/community/new')}>
        Read the community rules
      </Text>

      <ActionSheet
        visible={!!reporting}
        onClose={() => setReporting(null)}
        title="Why are you reporting this post?"
        actions={REPORT_REASONS.map((r) => ({ label: r, onPress: () => void report(r) }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  alias: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
