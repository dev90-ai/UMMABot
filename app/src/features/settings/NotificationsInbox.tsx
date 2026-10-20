import { useEffect } from 'react';
import { View } from 'react-native';

import { Card, EmptyState, Icon, IconButton, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { useNotifications } from '@/hooks/queries';
import { invalidate } from '@/hooks/useQuery';
import { formatMessageTime } from '@/lib/dates';
import { api } from '@/services/api';
import { colors, spacing } from '@/theme';
import type { AppNotification } from '@/types/domain';

const ICON: Record<AppNotification['kind'], string> = {
  appointment: 'calendar',
  counselling: 'inbox',
  checkin: 'activity',
  recommendation: 'feather',
  system: 'info',
};

export default function NotificationsInbox() {
  const list = useNotifications();
  const unread = list.data?.filter((n) => !n.read).length ?? 0;

  // Mark everything as read shortly after the inbox is opened.
  useEffect(() => {
    if (!unread) return;
    const t = setTimeout(() => {
      void api.notifications.markAllRead().then(() => invalidate('notifications'));
    }, 1500);
    return () => clearTimeout(t);
  }, [unread]);

  return (
    <Screen
      header="Notifications"
      headerRight={unread ? <IconButton icon="check-square" label="Mark all as read" onPress={() => void api.notifications.markAllRead().then(() => invalidate('notifications'))} /> : null}
      onRefresh={list.refetch}
      refreshing={list.refreshing}
    >
      {list.loading ? (
        <SkeletonCard />
      ) : !list.data?.length ? (
        <EmptyState icon="bell" title="You're all caught up" description="Updates about your counselling requests and appointments appear here." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {list.data.map((n) => (
            <Card key={n.id} style={{ gap: spacing.xs }} tone={n.read ? 'default' : 'info'} elevated={false}>
              <Row gap={spacing.sm}>
                <Icon name={ICON[n.kind]} size={16} color={n.read ? colors.textSecondary : colors.info} />
                <Text variant="bodyMedium" style={{ flex: 1 }}>
                  {n.title}
                </Text>
                <Text variant="caption" color="textMuted">
                  {formatMessageTime(n.createdAt)}
                </Text>
              </Row>
              <Text variant="secondary" color="textSecondary">
                {n.body}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
