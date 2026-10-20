import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Icon, InfoNote, Row, Screen, SkeletonCard, Text } from '@/components/ui';
import { SUPPORT_CATEGORY_ICON, SUPPORT_CATEGORY_LABEL } from '@/data/wellbeingExtras';
import { useSupportServices } from '@/hooks/queries';
import { callNumber } from '@/services/emergency';
import { colors, radius, spacing } from '@/theme';
import type { SupportService } from '@/types/domain';

const CACHE_KEY = 'ummabot.supportServices';

/**
 * UMMA Support Directory. Public like the crisis screen — reachable without signing in.
 * Contacts are managed by administrators; the last list is cached for offline use.
 */
export default function SupportDirectory() {
  const q = useSupportServices();
  const [cached, setCached] = useState<SupportService[] | null>(null);
  useEffect(() => {
    if (q.data) {
      void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(q.data)).catch(() => undefined);
    } else if (q.error) {
      void AsyncStorage.getItem(CACHE_KEY)
        .then((raw) => raw && setCached(JSON.parse(raw) as SupportService[]))
        .catch(() => undefined);
    }
  }, [q.data, q.error]);
  const services = q.data ?? cached ?? [];

  const groups = new Map<SupportService['category'], SupportService[]>();
  for (const s of services) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);

  return (
    <Screen header="UMMA Support Directory" onRefresh={q.refetch} refreshing={q.refreshing}>
      <InfoNote icon="life-buoy" tone="danger">
        In an emergency or if you might act on thoughts of harming yourself, use Emergency Support now.
      </InfoNote>
      <Button title="Emergency Support" icon="phone-call" variant="danger" onPress={() => router.push('/crisis')} />

      {q.loading ? (
        <SkeletonCard lines={4} />
      ) : !services.length ? (
        <EmptyState icon="wifi-off" title="Directory unavailable" description="Connect to the internet to load the latest university contacts." actionLabel="Try again" onAction={q.refetch} />
      ) : (
        [...groups.entries()].map(([cat, list]) => (
          <View key={cat} style={{ gap: spacing.sm }}>
            <Row gap={spacing.sm}>
              <Icon name={SUPPORT_CATEGORY_ICON[cat]} size={15} color={colors.primary} />
              <Text variant="overline" color="primary">
                {SUPPORT_CATEGORY_LABEL[cat]}
              </Text>
            </Row>
            {list.map((s) => (
              <Card key={s.id} style={{ gap: spacing.sm }}>
                <Text variant="subheading">{s.name}</Text>
                <Text variant="secondary" color="textSecondary">
                  {s.description}
                </Text>
                {s.location || s.hours ? (
                  <View style={{ gap: 2 }}>
                    {s.location ? <Detail icon="map-pin" text={s.location} /> : null}
                    {s.hours ? <Detail icon="clock" text={s.hours} /> : null}
                  </View>
                ) : null}
                <Row gap={spacing.sm}>
                  {s.phone ? <Button title="Call" icon="phone" size="sm" variant="secondary" style={{ flex: 1 }} onPress={() => callNumber(s.phone!, s.name)} /> : null}
                  {s.email ? (
                    <Button title="Email" icon="mail" size="sm" variant="outline" style={{ flex: 1 }} onPress={() => void Linking.openURL(`mailto:${s.email}`).catch(() => undefined)} />
                  ) : null}
                </Row>
              </Card>
            ))}
          </View>
        ))
      )}
      <Text variant="caption" color="textMuted" align="center" style={styles.foot}>
        Contacts are maintained by UMMA University Student Affairs.
      </Text>
    </Screen>
  );
}

function Detail({ icon, text }: { icon: string; text: string }) {
  return (
    <Row gap={spacing.sm}>
      <Icon name={icon} size={13} color={colors.textMuted} />
      <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
        {text}
      </Text>
    </Row>
  );
}

const styles = StyleSheet.create({
  foot: { marginTop: spacing.sm, borderRadius: radius.md },
});
