import { View } from 'react-native';

import { InfoNote, ListGroup, Screen, Section, Segmented, Text, ToggleItem } from '@/components/ui';
import { useSettings } from '@/hooks/queries';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useAuth, useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import type { DeepPartialPreferences } from '@/services/api/types';
import { spacing } from '@/theme';

export default function AiSettings() {
  const profile = useProfile();
  const { setProfile } = useAuth();
  const settings = useSettings();
  const { ai, conversation } = profile.preferences;

  const update = async (patch: DeepPartialPreferences) => {
    try {
      setProfile(await api.profile.updatePreferences(patch));
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  return (
    <Screen header="AI & conversations">
      {settings.data ? <InfoNote icon="cpu">{settings.data.aiDisclaimer}</InfoNote> : null}

      <Section title="Language & voice">
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textSecondary">
            Conversation language
          </Text>
          <Segmented
            value={ai.language ?? 'auto'}
            onChange={(language) => update({ ai: { language } })}
            options={[
              { value: 'auto', label: 'Automatic' },
              { value: 'en', label: 'English' },
              { value: 'so', label: 'Somali' },
            ]}
          />
          <Text variant="caption" color="textMuted">
            Automatic replies in the language you write or speak in. The app menus stay in English.
          </Text>
        </View>
        <ListGroup>
          <ToggleItem
            icon="volume-2"
            title="Read replies aloud"
            subtitle="UMMABot speaks each reply using your phone's voice. You can also tap Listen on any reply."
            value={!!ai.autoReadAloud}
            onValueChange={(v) => update({ ai: { autoReadAloud: v } })}
            last
          />
        </ListGroup>
        <InfoNote icon="mic">
          Tap the microphone in a chat to speak to UMMABot. Voice messages are transcribed securely and the recording is never stored.
        </InfoNote>
      </Section>

      <Section title="Response style">
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textSecondary">
            Tone
          </Text>
          <Segmented
            value={ai.tone}
            onChange={(tone) => update({ ai: { tone } })}
            options={[
              { value: 'gentle', label: 'Gentle' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'direct', label: 'Direct' },
            ]}
          />
        </View>
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textSecondary">
            Response length
          </Text>
          <Segmented
            value={ai.responseLength}
            onChange={(responseLength) => update({ ai: { responseLength } })}
            options={[
              { value: 'concise', label: 'Concise' },
              { value: 'detailed', label: 'Detailed' },
            ]}
          />
        </View>
        <ListGroup>
          <ToggleItem
            icon="user"
            title="Personalise responses"
            subtitle="Use your first name and your chosen preferences. Health details are never used for personalisation."
            value={ai.usePersonalization}
            onValueChange={(v) => update({ ai: { usePersonalization: v } })}
            last
          />
        </ListGroup>
      </Section>

      <Section title="Conversation settings">
        <ListGroup>
          <ToggleItem
            icon="grid"
            title="Show suggested topics"
            value={conversation.showSuggestedTopics}
            onValueChange={(v) => update({ conversation: { showSuggestedTopics: v } })}
            last
          />
        </ListGroup>
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textSecondary">
            Automatically delete conversations
          </Text>
          <Segmented
            value={String(conversation.autoDeleteDays) as '0' | '30' | '90'}
            onChange={(v) => update({ conversation: { autoDeleteDays: Number(v) as 0 | 30 | 90 } })}
            options={[
              { value: '0', label: 'Never' },
              { value: '30', label: 'After 30 days' },
              { value: '90', label: 'After 90 days' },
            ]}
          />
          <Text variant="caption" color="textMuted">
            Conversations not updated within this period are permanently deleted.
          </Text>
        </View>
      </Section>
    </Screen>
  );
}
