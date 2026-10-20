import { View } from 'react-native';

import { Badge, Card, Row, Text } from '@/components/ui';
import { MODE_LABEL, REASON_LABEL, TIME_LABEL } from '@/data/labels';
import { formatDate, formatRelativeDay } from '@/lib/dates';
import { spacing } from '@/theme';
import type { CounsellingRequest } from '@/types/domain';
import { RequestStatusBadge } from './StatusBadge';

export function RequestCard({ request: r, onPress, showCounsellor }: { request: CounsellingRequest; onPress: () => void; showCounsellor?: boolean }) {
  return (
    <Card onPress={onPress} accessibilityLabel={`${REASON_LABEL[r.reason]} request from ${r.studentName}, ${r.status}`} style={{ gap: spacing.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={spacing.xs} style={{ flex: 1 }}>
          <RequestStatusBadge status={r.status} />
          {r.urgency === 'priority' ? <Badge label="Priority" tone="danger" icon="alert-circle" /> : null}
        </Row>
        <Text variant="caption" color="textMuted">
          {formatRelativeDay(r.createdAt)}
        </Text>
      </Row>
      <View style={{ gap: 2 }}>
        <Text variant="subheading">{REASON_LABEL[r.reason]}</Text>
        <Text variant="secondary" color="textSecondary">
          {r.studentName}
          {showCounsellor ? ` · ${r.counsellorName ?? 'Unassigned'}` : ''}
        </Text>
      </View>
      <Text variant="caption" color="textMuted">
        Prefers {formatDate(r.preferredDate + 'T12:00:00')} · {TIME_LABEL[r.preferredTime].split(' ')[0]} · {MODE_LABEL[r.preferredMode]}
      </Text>
    </Card>
  );
}
