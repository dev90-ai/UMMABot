import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LogoMark } from '@/components/brand/Logo';
import { Badge, Card, EmptyState, Icon, IconButton, InfoNote, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { CHAT_TOPICS } from '@/data/labels';
import { useChatSessions, useSettings } from '@/hooks/queries';
import { formatRelativeDay } from '@/lib/dates';
import { useProfile } from '@/providers/AuthProvider';
import { colors, fonts, radius, spacing } from '@/theme';

export default function ChatHome() {
  const profile = useProfile();
  const sessions = useChatSessions();
  const settings = useSettings();
  const [draft, setDraft] = useState('');

  const start = (params: { prompt?: string; topic?: string }) =>
    router.push({ pathname: '/conversation/[id]', params: { id: 'new', ...params } });

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    start({ prompt: text });
  };

  const aiOff = settings.data && !settings.data.aiEnabled;

  return (
    <Screen
      title="UMMABot"
      subtitle="Your AI wellbeing assistant"
      titleRight={
        <View style={{ flexDirection: 'row' }}>
          <IconButton icon="clock" label="Conversation history" onPress={() => router.push('/conversation/history')} />
          <IconButton icon="edit" label="New conversation" onPress={() => start({})} />
        </View>
      }
      onRefresh={sessions.refetch}
      refreshing={sessions.refreshing}
      keyboard
      inTabs
      footer={
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={aiOff ? 'Chat is temporarily unavailable' : 'Message UMMABot…'}
            placeholderTextColor={colors.textMuted}
            editable={!aiOff}
            multiline
            maxLength={2000}
            style={styles.input}
            accessibilityLabel="Message UMMABot"
          />
          <Pressable
            onPress={send}
            disabled={!draft.trim() || !!aiOff}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={[styles.send, (!draft.trim() || aiOff) && { opacity: 0.4 }]}
          >
            <Icon name="arrow-up" size={20} color={colors.textInverse} />
          </Pressable>
        </View>
      }
    >
      <Card style={styles.intro}>
        <LogoMark size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheading">Hi {profile.fullName.split(' ')[0]}, what's on your mind?</Text>
          <Text variant="caption" color="textSecondary">
            I can listen, help you think things through and suggest practical next steps.
          </Text>
        </View>
      </Card>

      {aiOff ? (
        <InfoNote icon="alert-triangle" tone="warning">
          UMMABot chat is temporarily unavailable. You can still use exercises, resources and book counselling.
        </InfoNote>
      ) : null}

      {profile.preferences.conversation.showSuggestedTopics ? (
        <Section title="Suggested topics">
          <View style={styles.topics}>
            {CHAT_TOPICS.map((t) => (
              <Pressable
                key={t.key}
                onPress={() => start({ prompt: t.prompt, topic: t.key })}
                disabled={!!aiOff}
                accessibilityRole="button"
                accessibilityLabel={`Talk about ${t.label}`}
                style={({ pressed }) => [styles.topic, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <Icon name={t.icon} size={18} color={colors.primary} />
                <Text variant="label" numberOfLines={2} style={{ flex: 1 }}>
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Section>
      ) : null}

      <Section title="Recent conversations" action={sessions.data?.length ? 'View all' : undefined} onAction={() => router.push('/conversation/history')}>
        {sessions.loading ? (
          <SkeletonCard lines={2} />
        ) : !sessions.data?.length ? (
          <EmptyState
            icon="message-square"
            title="No conversations yet"
            description={profile.preferences.privacy.saveChatHistory ? 'Your conversations will appear here.' : 'Chat history is turned off, so conversations are not saved.'}
          />
        ) : (
          <View style={styles.list}>
            {sessions.data.slice(0, 4).map((s, i, arr) => (
              <Pressable
                key={s.id}
                onPress={() => router.push(`/conversation/${s.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${s.title}, ${formatRelativeDay(s.updatedAt)}`}
                style={({ pressed }) => [styles.row, i < arr.length - 1 && styles.border, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {s.title}
                    </Text>
                    {s.highestRiskLevel >= 2 ? <Badge label="Support suggested" tone="warning" /> : null}
                  </View>
                  {s.lastMessagePreview ? (
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                      {s.lastMessagePreview.replace(/\n/g, ' ')}
                    </Text>
                  ) : null}
                </View>
                <Text variant="caption" color="textMuted">
                  {formatRelativeDay(s.updatedAt)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </Section>

      <Text variant="caption" color="textMuted" align="center">
        UMMABot is an AI assistant, not a counsellor or medical professional. In an emergency, use Emergency Support.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  topic: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    minHeight: 56,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  border: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
