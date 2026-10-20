import { router } from 'expo-router';

import { Badge, EmptyState, ListGroup, ListItem, Screen, Section, SkeletonCard } from '@/components/ui';
import { BAND_COPY, CHECKINS, CHECKIN_TYPE_LABEL } from '@/data/checkins';
import { useCheckins } from '@/hooks/queries';
import { formatDateTime } from '@/lib/dates';

const BAND_TONE = { steady: 'success', moderate: 'warning', attention: 'danger' } as const;

export default function CheckinHistory() {
  const checkins = useCheckins();
  return (
    <Screen header="Check-ins" onRefresh={checkins.refetch} refreshing={checkins.refreshing}>
      <Section title="Start a check-in">
        <ListGroup>
          {CHECKINS.map((c, i) => (
            <ListItem key={c.type} icon={c.icon} title={c.title} subtitle={c.description} onPress={() => router.push(`/checkin/${c.type}`)} last={i === CHECKINS.length - 1} />
          ))}
        </ListGroup>
      </Section>
      <Section title="Your history">
        {checkins.loading ? (
          <SkeletonCard />
        ) : !checkins.data?.length ? (
          <EmptyState icon="clipboard" title="No check-ins yet" description="Completed check-ins will appear here." />
        ) : (
          <ListGroup>
            {checkins.data.map((c, i) => (
              <ListItem
                key={c.id}
                title={CHECKIN_TYPE_LABEL[c.type]}
                subtitle={formatDateTime(c.createdAt)}
                right={<Badge label={BAND_COPY[c.band].label} tone={BAND_TONE[c.band]} />}
                onPress={() => router.push(`/checkin/result/${c.id}`)}
                last={i === checkins.data!.length - 1}
              />
            ))}
          </ListGroup>
        )}
      </Section>
    </Screen>
  );
}
