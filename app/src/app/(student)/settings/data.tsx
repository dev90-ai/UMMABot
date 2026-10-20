import { useEffect, useState } from 'react';
import { Alert, Share } from 'react-native';

import { InfoNote, ListGroup, ListItem, Screen, Section } from '@/components/ui';
import { invalidate } from '@/hooks/useQuery';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { getTrustedContact, setTrustedContact, type TrustedContact } from '@/services/emergency';
import { clearRecentResources } from '@/services/recent';

export default function DataManagement() {
  const profile = useProfile();
  const [trusted, setTrusted] = useState<TrustedContact | null>(null);

  useEffect(() => {
    void getTrustedContact().then(setTrusted);
  }, []);

  const exportData = async () => {
    try {
      const json = await api.profile.exportMyData();
      await Share.share({ title: 'My UMMABot data', message: json });
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  const deleteChats = () =>
    Alert.alert('Delete all conversations?', 'All of your UMMABot conversations will be permanently deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: async () => {
          await api.chat.deleteAllSessions();
          invalidate('chatSessions', 'chatMessages');
          toast.success('All conversations deleted');
        },
      },
    ]);

  return (
    <Screen header="Data management">
      <InfoNote icon="info">You can export or delete your personal data at any time, in line with the Kenya Data Protection Act, 2019.</InfoNote>
      <Section title="Your data">
        <ListGroup>
          <ListItem icon="download" title="Export my data" subtitle="A copy of your profile, entries and conversations (JSON)" onPress={exportData} />
          <ListItem icon="message-square" title="Delete all conversations" onPress={deleteChats} />
          <ListItem
            icon="clock"
            title="Clear recently viewed"
            onPress={async () => {
              await clearRecentResources(profile.id);
              toast.success('Cleared');
            }}
          />
          <ListItem
            icon="user-x"
            title="Remove trusted contact"
            subtitle={trusted ? `${trusted.name} · stored on this device only` : 'None saved'}
            onPress={
              trusted
                ? async () => {
                    await setTrustedContact(null);
                    setTrusted(null);
                    toast.success('Trusted contact removed');
                  }
                : undefined
            }
            last
          />
        </ListGroup>
      </Section>
      <InfoNote icon="shield">
        To request permanent deletion of your account, contact the university data protection office (Profile → Help and support).
      </InfoNote>
    </Screen>
  );
}
