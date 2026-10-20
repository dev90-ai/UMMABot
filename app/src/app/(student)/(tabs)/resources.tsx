import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card, Chip, EmptyState, ErrorState, Icon, Input, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { CATEGORY_ICON, CATEGORY_LABEL, RESOURCE_CATEGORIES } from '@/data/resources';
import { useResources } from '@/hooks/queries';
import { colors, radius, spacing } from '@/theme';
import type { ResourceCategory } from '@/types/domain';

export default function Resources() {
  const resources = useResources();
  const [category, setCategory] = useState<ResourceCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (resources.data ?? []).filter(
      (r) => (category === 'all' || r.category === category) && (!q || r.title.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q)),
    );
  }, [resources.data, category, query]);

  return (
    <Screen title="Resources" subtitle="Trusted information for student wellbeing" onRefresh={resources.refetch} refreshing={resources.refreshing}>
      <Input icon="search" placeholder="Search topics, e.g. exam stress" value={query} onChangeText={setQuery} returnKeyType="search" maxLength={60} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
        <Chip label="All" selected={category === 'all'} onPress={() => setCategory('all')} />
        {RESOURCE_CATEGORIES.map((c) => (
          <Chip key={c.key} label={c.label} icon={c.icon} selected={category === c.key} onPress={() => setCategory(c.key)} />
        ))}
      </ScrollView>

      {category === 'all' && !query ? (
        <View style={styles.quick}>
          <Pressable onPress={() => router.push('/crisis')} style={[styles.quickCard, { backgroundColor: colors.dangerSoft }]} accessibilityRole="button" accessibilityLabel="Emergency support">
            <Icon name="life-buoy" size={20} color={colors.danger} />
            <Text variant="label" color="danger" style={styles.quickLabel} numberOfLines={2}>
              Emergency support
            </Text>
          </Pressable>
          <Pressable onPress={() => router.push('/counselling')} style={[styles.quickCard, { backgroundColor: colors.primarySoft }]} accessibilityRole="button" accessibilityLabel="Counselling service">
            <Icon name="user-check" size={20} color={colors.primary} />
            <Text variant="label" color="primary" style={styles.quickLabel} numberOfLines={2}>
              Counselling service
            </Text>
          </Pressable>
        </View>
      ) : null}
      {category === 'all' && !query ? (
        <View style={styles.quick}>
          <Pressable onPress={() => router.push('/community')} style={[styles.quickCard, { backgroundColor: colors.accentSoft }]} accessibilityRole="button" accessibilityLabel="Peer support">
            <Icon name="users" size={20} color={colors.accent} />
            <Text variant="label" color="accent" style={styles.quickLabel} numberOfLines={2}>
              Peer support
            </Text>
          </Pressable>
          <Pressable onPress={() => router.push('/support-directory')} style={[styles.quickCard, { backgroundColor: colors.surfaceMuted }]} accessibilityRole="button" accessibilityLabel="UMMA support directory">
            <Icon name="book" size={20} color={colors.text} />
            <Text variant="label" style={styles.quickLabel} numberOfLines={2}>
              Support directory
            </Text>
          </Pressable>
        </View>
      ) : null}

      {resources.loading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : resources.error ? (
        <ErrorState message={resources.error.message} onRetry={resources.refetch} />
      ) : !filtered.length ? (
        <EmptyState icon="search" title="No resources found" description="Try another category or search term." />
      ) : (
        <View style={{ gap: spacing.md }}>
          {filtered.map((r) => (
            <Card key={r.id} onPress={() => router.push(`/resource/${r.id}`)} accessibilityLabel={`${r.title}. ${r.summary}`} style={{ gap: spacing.sm }}>
              <Row gap={spacing.sm}>
                <Icon name={CATEGORY_ICON[r.category]} size={14} color={colors.primary} />
                <Text variant="overline" color="primary">
                  {CATEGORY_LABEL[r.category]}
                </Text>
              </Row>
              <Text variant="subheading">{r.title}</Text>
              <Text variant="secondary" color="textSecondary" numberOfLines={2}>
                {r.summary}
              </Text>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="caption" color="textMuted">
                  {r.readMinutes} min read
                </Text>
                <Icon name="arrow-right" size={16} color={colors.textMuted} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: spacing.sm },
  quickCard: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md, minHeight: 56, overflow: 'hidden' },
  // Labels wrap inside the card instead of overflowing on narrow phones / larger font sizes.
  quickLabel: { flex: 1, flexShrink: 1 },
});
