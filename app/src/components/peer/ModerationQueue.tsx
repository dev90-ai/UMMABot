import { useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, Card, EmptyState, ErrorState, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { RISK_LABEL } from '@/data/labels';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { formatMessageTime } from '@/lib/dates';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';
import type { ModerationItem } from '@/types/domain';

const FLAG_LABEL: Record<string, string> = {
  crisis: 'Crisis language',
  concerning: 'Distress',
  personal_info: 'Personal details',
  link: 'Link',
  needs_review: 'Needs review',
  suicidal_intent: 'Suicidal language',
  self_harm: 'Self-harm',
  immediate_danger: 'Immediate danger',
  harm_to_others: 'Harm to others',
  hopelessness: 'Hopelessness',
  severe_distress: 'Severe distress',
  significant_anxiety: 'Anxiety',
  substance_use: 'Substance use',
  safety_concern: 'Safety concern',
  functioning: 'Daily functioning',
  harassment: 'Harassment',
  hate: 'Hate',
  sexual: 'Sexual content',
  violence: 'Violence',
  spam: 'Spam',
};

/** Posts and replies held by automated screening or by student reports. */
export function ModerationQueue() {
  const q = useQuery('moderationQueue', () => api.peer.moderationQueue(), { staleMs: 10_000 });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (item: ModerationItem, action: 'approve' | 'remove') => {
    setBusy(item.id + action);
    try {
      await api.peer.moderate(item.targetType, item.id, action);
      invalidate('moderationQueue', 'peerPosts', 'peerPost');
      toast.success(action === 'approve' ? 'Published' : 'Removed');
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen header="Peer support moderation" onRefresh={q.refetch} refreshing={q.refreshing}>
      <InfoNote icon="shield">
        Safe posts publish automatically. Items here were held by screening or reported by students. Authors are anonymous to other students; crisis-level posts also create a safety alert.
      </InfoNote>
      {q.loading ? (
        <SkeletonCard lines={4} />
      ) : q.error ? (
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      ) : !q.data?.length ? (
        <EmptyState icon="check-circle" title="Nothing to review" description="New held or reported items will appear here." />
      ) : (
        q.data.map((item) => (
          <Card key={item.targetType + item.id} style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label">
                {item.targetType === 'post' ? 'Post' : 'Reply'} · {item.alias}
              </Text>
              <Badge label={RISK_LABEL[item.riskLevel]} tone={item.riskLevel === 3 ? 'danger' : item.riskLevel === 2 ? 'warning' : 'neutral'} />
            </Row>
            <Text variant="body">{item.body}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {item.flags.map((f) => (
                <Badge key={f} label={FLAG_LABEL[f] ?? f} tone="warning" />
              ))}
              {item.reportCount ? <Badge label={`${item.reportCount} report${item.reportCount === 1 ? '' : 's'}`} tone="danger" /> : null}
            </View>
            {item.reportReasons.length ? (
              <Text variant="caption" color="textSecondary">
                Reported for: {item.reportReasons.join(', ')}
              </Text>
            ) : null}
            <Text variant="caption" color="textMuted">
              {formatMessageTime(item.createdAt)} · {item.status === 'pending_review' ? 'Hidden until reviewed' : 'Visible'}
            </Text>
            <Row gap={spacing.sm}>
              <Button title="Publish" size="sm" variant="secondary" icon="check" style={{ flex: 1 }} loading={busy === item.id + 'approve'} onPress={() => void act(item, 'approve')} />
              <Button title="Remove" size="sm" variant="danger" icon="trash-2" style={{ flex: 1 }} loading={busy === item.id + 'remove'} onPress={() => void act(item, 'remove')} />
            </Row>
          </Card>
        ))
      )}
    </Screen>
  );
}
