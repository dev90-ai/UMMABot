import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, DemoBadge, EmptyState, Icon, ListGroup, ListItem, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { CATEGORY_ICON, CATEGORY_LABEL } from '@/data/resources';
import { useResources } from '@/hooks/queries';
import { useQuery } from '@/hooks/useQuery';
import { formatDate } from '@/lib/dates';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { pushRecentResource } from '@/services/recent';
import { colors, radius, spacing } from '@/theme';

export default function ResourceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const { data: r, loading, error } = useQuery(`resource:${id}`, () => api.content.getResource(id), { staleMs: 5 * 60_000 });
  const all = useResources();
  const [done, setDone] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!r) return;
    void api.content.recordResourceView(r.id).catch(() => undefined);
    void pushRecentResource(profile.id, r.id);
  }, [r, profile.id]);

  if (loading) {
    return (
      <Screen header="Resource">
        <SkeletonCard lines={6} />
      </Screen>
    );
  }
  if (error || !r) {
    return (
      <Screen header="Resource">
        <EmptyState title="Resource unavailable" description={error?.message ?? 'This resource may have been removed.'} />
      </Screen>
    );
  }

  const related = r.relatedIds.map((rid) => all.data?.find((x) => x.id === rid)).filter(Boolean);

  return (
    <Screen header={CATEGORY_LABEL[r.category]}>
      <View style={{ gap: spacing.sm }}>
        <Row gap={spacing.sm}>
          <Icon name={CATEGORY_ICON[r.category]} size={14} color={colors.primary} />
          <Text variant="overline" color="primary">
            {CATEGORY_LABEL[r.category]} · {r.readMinutes} min read
          </Text>
        </Row>
        <Text variant="display" accessibilityRole="header">
          {r.title}
        </Text>
        <Text variant="body" color="textSecondary">
          {r.summary}
        </Text>
        <Row gap={spacing.sm}>
          <Text variant="caption" color="textMuted">
            Updated {formatDate(r.updatedAt)}
          </Text>
          {r.isDemo ? <DemoBadge /> : null}
        </Row>
      </View>

      <View style={{ gap: spacing.lg }}>
        {r.body.split(/\n{2,}/).map((p, i) => (
          <Text key={i} variant="body" style={{ lineHeight: 24 }}>
            {p}
          </Text>
        ))}
      </View>

      {r.recommendedActions.length ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="subheading">Recommended actions</Text>
          {r.recommendedActions.map((a, i) => (
            <Pressable
              key={i}
              onPress={() => setDone((d) => ({ ...d, [i]: !d[i] }))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!done[i] }}
              accessibilityLabel={a}
              style={styles.action}
            >
              <View style={[styles.box, done[i] && styles.boxOn]}>{done[i] ? <Icon name="check" size={13} color={colors.textInverse} /> : null}</View>
              <Text variant="secondary" color={done[i] ? 'textMuted' : 'text'} style={[{ flex: 1 }, done[i] && { textDecorationLine: 'line-through' }]}>
                {a}
              </Text>
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Card tone="muted" elevated={false} style={{ gap: spacing.md }}>
        <Text variant="subheading">Want to talk it through?</Text>
        <Button
          title="Discuss with UMMABot"
          icon="message-circle"
          variant="secondary"
          onPress={() => router.push({ pathname: '/conversation/[id]', params: { id: 'new', prompt: `I've been reading about "${r.title}" and would like to talk about it.` } })}
        />
        <Button title="Book counselling" icon="user-check" variant="outline" onPress={() => router.push('/counselling/request')} />
      </Card>

      {related.length ? (
        <Section title="Related resources">
          <ListGroup>
            {related.map((x, i) => (
              <ListItem key={x!.id} icon="file-text" title={x!.title} subtitle={`${x!.readMinutes} min read`} onPress={() => router.push(`/resource/${x!.id}`)} last={i === related.length - 1} />
            ))}
          </ListGroup>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  action: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  box: {
    width: 20,
    height: 20,
    borderRadius: radius.sm - 3,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
