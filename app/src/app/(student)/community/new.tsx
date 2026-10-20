import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Icon, Input, Screen, Text } from '@/components/ui';
import { COMMUNITY_RULES, PEER_TOPICS } from '@/data/wellbeingExtras';
import { invalidate, useMutation } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { colors, radius, spacing } from '@/theme';
import type { PeerTopic } from '@/types/domain';

/** Share an anonymous post. Every post is screened; concerning posts go to human review. */
export default function NewPost() {
  const [topic, setTopic] = useState<PeerTopic>('general');
  const [body, setBody] = useState('');
  const [agreed, setAgreed] = useState(false);

  const submit = useMutation(async () => {
    const r = await api.peer.createPost({ topic, body });
    invalidate('peerPosts');
    if (r.showCrisisSupport) {
      Alert.alert('We are here for you', r.message, [
        { text: 'Get support now', onPress: () => router.replace('/crisis') },
        { text: 'Book a counsellor', onPress: () => router.replace('/counselling/request') },
        { text: 'Close', style: 'cancel', onPress: () => router.back() },
      ]);
      return;
    }
    toast[r.status === 'published' ? 'success' : 'info'](r.message);
    router.back();
  });

  return (
    <Screen
      header="Share anonymously"
      keyboard
      footer={<Button title="Post anonymously" icon="send" onPress={() => submit.mutate()} loading={submit.loading} disabled={!agreed || body.trim().length < 10} />}
    >
      <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
        <Text variant="subheading">Community rules</Text>
        {COMMUNITY_RULES.map((r) => (
          <View key={r} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text variant="secondary" color="textMuted">
              •
            </Text>
            <Text variant="secondary" color="textSecondary" style={{ flex: 1 }}>
              {r}
            </Text>
          </View>
        ))}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text variant="subheading">Topic</Text>
        <View style={styles.wrap}>
          {PEER_TOPICS.map((t) => (
            <Chip key={t.key} label={t.label} icon={t.icon} selected={topic === t.key} onPress={() => setTopic(t.key)} />
          ))}
        </View>
      </View>

      <Input
        label="Your post"
        placeholder="Share an experience, ask how others cope, or offer encouragement…"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={1500}
        showCount
        error={submit.error?.fieldErrors?.body}
        hint="Posted under a random anonymous name. Never include names, numbers or contact details."
      />

      <Pressable onPress={() => setAgreed((a) => !a)} style={styles.agree} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
        <View style={[styles.box, agreed && styles.boxOn]}>{agreed ? <Icon name="check" size={14} color={colors.textInverse} /> : null}</View>
        <Text variant="secondary" style={{ flex: 1 }}>
          I agree to the community rules and understand posts may be reviewed by the counselling team.
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  agree: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  box: { width: 22, height: 22, borderRadius: radius.sm - 2, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
