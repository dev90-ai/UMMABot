import { router } from 'expo-router';

import { InfoNote, ListGroup, ListItem, Screen, Section, ToggleItem } from '@/components/ui';
import { invalidate } from '@/hooks/useQuery';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useAuth, useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import type { PrivacyPreferences } from '@/types/domain';

export default function PrivacySettings() {
  const profile = useProfile();
  const { setProfile } = useAuth();
  const p = profile.preferences.privacy;

  const update = async (patch: Partial<PrivacyPreferences>) => {
    try {
      setProfile(await api.profile.updatePreferences({ privacy: patch }));
      invalidate('chatSessions');
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen header="Privacy settings">
      <InfoNote icon="shield" tone="primary">
        You decide what is saved and who can see it. Changes apply immediately.
      </InfoNote>
      <Section title="Conversations">
        <ListGroup>
          <ToggleItem
            icon="save"
            title="Save chat history"
            subtitle="When off, new conversations are not stored after you leave them."
            value={p.saveChatHistory}
            onValueChange={(v) => update({ saveChatHistory: v })}
            last
          />
        </ListGroup>
      </Section>
      <Section title="Sharing">
        <ListGroup>
          <ToggleItem
            icon="share-2"
            title="Share check-in summaries with my counsellor"
            subtitle="Only counsellors assigned to your requests can see your check-in scores. Your answers, mood notes, journal and chats are never shared."
            value={p.shareCheckinSummaryWithCounsellor}
            onValueChange={(v) => update({ shareCheckinSummaryWithCounsellor: v })}
          />
          <ToggleItem
            icon="bar-chart-2"
            title="Contribute to anonymous statistics"
            subtitle="Helps the university improve services. Only aggregated counts are used, never your identity."
            value={p.anonymousAnalytics}
            onValueChange={(v) => update({ anonymousAnalytics: v })}
            last
          />
        </ListGroup>
      </Section>
      <Section title="Learn more">
        <ListGroup>
          <ListItem icon="file-text" title="How your data is handled" onPress={() => router.push('/legal/privacy')} />
          <ListItem icon="database" title="Data management" subtitle="Export or delete your data" onPress={() => router.push('/settings/data')} last />
        </ListGroup>
      </Section>
    </Screen>
  );
}
