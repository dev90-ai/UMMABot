import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/Logo';
import { ConcernBanner, CrisisBanner, MessageBubble, RecordingBar, TypingIndicator } from '@/components/chat/ChatParts';
import { MAX_RECORDING_MS, speak, useSpeaker, useVoiceRecorder } from '@/features/voice/voice';
import type { VoiceInput } from '@/services/api/types';
import { ActionSheet, Button, Chip, Icon, IconButton, Input, Text } from '@/components/ui';
import { CHAT_TOPICS } from '@/data/labels';
import { invalidate, useQuery } from '@/hooks/useQuery';
import { toAppError } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { useProfile } from '@/providers/AuthProvider';
import { classifyRisk } from '@/safety/riskClassifier';
import { api } from '@/services/api';
import { colors, fonts, radius, spacing } from '@/theme';
import type { ChatMessage, RiskLevel } from '@/types/domain';

type Item = { kind: 'message'; message: ChatMessage } | { kind: 'concern'; id: string } | { kind: 'crisis'; id: string };

const REPORT_REASONS = ['Unhelpful or off-topic', 'Inaccurate information', 'Inappropriate or harmful', 'Something else'];

export default function Conversation() {
  const params = useLocalSearchParams<{ id: string; prompt?: string; topic?: string }>();
  const insets = useSafeAreaInsets();
  // Scoped to THIS screen: a global router.setParams would hit the crisis screen if it opened first.
  const navigation = useNavigation();
  const profile = useProfile();
  const [sessionId, setSessionId] = useState<string | null>(params.id && params.id !== 'new' ? params.id : null);
  const [title, setTitle] = useState('New conversation');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [risk, setRisk] = useState<RiskLevel>(1);
  const [concernDismissed, setConcernDismissed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<ChatMessage | null>(null);
  const [reportFor, setReportFor] = useState<ChatMessage | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');
  const listRef = useRef<FlatList<Item>>(null);
  const autoSent = useRef(false);
  const crisisShown = useRef(false);

  // History is loaded only for conversations opened from history, never after the first send in a new one.
  const initialId = useRef(params.id).current;
  const existing = useQuery(initialId && initialId !== 'new' ? `chatMessages:${initialId}` : null, () => api.chat.getMessages(initialId), {
    refetchOnFocus: false,
    staleMs: 0,
  });

  useEffect(() => {
    if (existing.data) {
      setMessages(existing.data);
      setRisk(existing.data.reduce<RiskLevel>((m, x) => (Math.max(m, x.riskLevel ?? 1) as RiskLevel), 1));
    }
  }, [existing.data]);

  useEffect(() => {
    if (!sessionId) return;
    void api.chat.listSessions().then((all) => {
      const s = all.find((x) => x.id === sessionId);
      if (s) setTitle(s.title);
    });
  }, [sessionId]);

  const openCrisis = useCallback(() => router.push('/crisis'), []);

  const voice = useVoiceRecorder();
  const speaker = useSpeaker();
  const autoRead = profile.preferences.ai.autoReadAloud;

  const send = useCallback(
    async (text: string, topic?: string | null, audio?: VoiceInput) => {
      const content = text.trim();
      if ((!content && !audio) || sending) return;
      // Immediate client-side safety check so crisis support never waits on the network.
      const local = audio ? 1 : classifyRisk(content).level;
      const temp: ChatMessage = {
        id: `temp-${Date.now()}`,
        sessionId: sessionId ?? 'new',
        role: 'user',
        content: audio ? 'Voice message — transcribing…' : content,
        riskLevel: local,
        reported: false,
        resourceIds: [],
        language: null,
        fromVoice: !!audio,
        createdAt: new Date().toISOString(),
      };
      setMessages((m) => [...m, temp]);
      setDraft('');
      setSending(true);
      if (local === 3 && !crisisShown.current) {
        crisisShown.current = true;
        openCrisis();
      }
      try {
        const reply = await api.chat.send({ sessionId, content, topic: topic ?? params.topic ?? null, audio });
        setMessages((m) => [...m.filter((x) => x.id !== temp.id), reply.userMessage, reply.assistantMessage]);
        setRisk((r) => (Math.max(r, reply.riskLevel) as RiskLevel));
        if (!sessionId) {
          setSessionId(reply.session.id);
          setTitle(reply.session.title);
          navigation.setParams({ id: reply.session.id, prompt: undefined } as never);
        }
        if (reply.riskLevel === 3 && !crisisShown.current) {
          crisisShown.current = true;
          openCrisis();
        }
        if (autoRead && reply.riskLevel < 3) {
          void speak(reply.assistantMessage.content, reply.assistantMessage.language);
        }
        invalidate('chatSessions');
      } catch (err) {
        setMessages((m) => m.filter((x) => x.id !== temp.id));
        if (!audio) setDraft(content);
        toast.error(toAppError(err).message);
      } finally {
        setSending(false);
      }
    },
    [sending, sessionId, params.topic, openCrisis, navigation, autoRead],
  );

  // Starting from a suggested topic / quick composer sends the first message automatically.
  useEffect(() => {
    if (params.prompt && !autoSent.current && params.id === 'new') {
      autoSent.current = true;
      void send(params.prompt, params.topic);
    }
  }, [params.prompt, params.id, params.topic, send]);

  const startRecording = async () => {
    try {
      await voice.start();
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };
  const finishRecording = async () => {
    try {
      const audio = await voice.stop();
      if (!audio) return toast.info('That recording was too short. Hold on a moment longer and try again.');
      await send('', null, audio);
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };
  // Hard limit: stop automatically at the maximum length.
  useEffect(() => {
    if (voice.isRecording && voice.durationMs >= MAX_RECORDING_MS) void finishRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.isRecording, voice.durationMs]);

  const toggleSpeak = async (m: ChatMessage) => {
    const problem = await speaker.toggle(m.id, m.content, m.language);
    if (problem) toast.info(problem);
  };

  const items: Item[] = messages.map((m) => ({ kind: 'message' as const, message: m }));
  if (risk === 3) items.push({ kind: 'crisis', id: 'crisis' });
  else if (risk === 2 && !concernDismissed) items.push({ kind: 'concern', id: 'concern' });

  const requestHuman = () => router.push({ pathname: '/counselling/request', params: { from: 'chat' } });

  const confirmClear = () =>
    Alert.alert('Clear conversation?', 'All messages in this conversation will be permanently deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          if (!sessionId) return setMessages([]);
          await api.chat.clearSession(sessionId);
          setMessages([]);
          setRisk(1);
          invalidate('chatSessions');
        },
      },
    ]);

  const confirmDelete = () =>
    Alert.alert('Delete conversation?', 'This conversation will be permanently deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (sessionId) await api.chat.deleteSession(sessionId);
          invalidate('chatSessions');
          router.back();
        },
      },
    ]);

  const saveRename = async () => {
    if (!sessionId) return setRenaming(false);
    try {
      const s = await api.chat.renameSession(sessionId, renameText);
      setTitle(s.title);
      invalidate('chatSessions');
      setRenaming(false);
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };

  const report = async (reason: string) => {
    if (!reportFor) return;
    try {
      await api.chat.reportMessage(reportFor.id, reason);
      setMessages((m) => m.map((x) => (x.id === reportFor.id ? { ...x, reported: true } : x)));
      toast.success('Thanks — this response has been reported for review.');
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setReportFor(null);
    }
  };

  const empty = messages.length === 0 && !sending && !existing.loading;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-left" label="Back" size={26} onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))} />
        <View style={styles.headerTitle}>
          <Text variant="subheading" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" color="textMuted">
            {profile.preferences.privacy.saveChatHistory ? 'AI assistant · Private' : 'AI assistant · History off'}
          </Text>
        </View>
        <IconButton icon="more-vertical" label="Conversation options" onPress={() => setMenuOpen(true)} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {empty ? (
          <View style={styles.empty}>
            <LogoMark size={56} />
            <Text variant="title" align="center">
              How can I support you today?
            </Text>
            <Text variant="secondary" color="textSecondary" align="center">
              Share what's on your mind. I'll listen and suggest practical next steps. I'm an AI, not a counsellor — I can help you connect with one at any time.
            </Text>
            <View style={styles.chips}>
              {CHAT_TOPICS.slice(0, 6).map((t) => (
                <Chip key={t.key} label={t.label} icon={t.icon} onPress={() => send(t.prompt, t.key)} />
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={items}
            keyExtractor={(it) => (it.kind === 'message' ? it.message.id : it.id)}
            contentContainerStyle={{ paddingVertical: spacing.lg }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) =>
              item.kind === 'message' ? (
                <MessageBubble
                  message={item.message}
                  onLongPress={() => setSelected(item.message)}
                  speaking={speaker.speakingId === item.message.id}
                  onSpeak={item.message.role === 'assistant' ? () => void toggleSpeak(item.message) : undefined}
                  onOpenResource={(rid) => router.push(`/resource/${rid}`)}
                />
              ) : item.kind === 'crisis' ? (
                <CrisisBanner onOpen={openCrisis} />
              ) : (
                <ConcernBanner onRequest={requestHuman} onDismiss={() => setConcernDismissed(true)} />
              )
            }
            ListFooterComponent={sending ? <TypingIndicator /> : null}
          />
        )}

        <View style={[styles.composerWrap, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable onPress={requestHuman} style={styles.humanLink} accessibilityRole="button" accessibilityLabel="Request human support">
            <Icon name="user-check" size={14} color={colors.primary} />
            <Text variant="caption" color="primary" style={{ fontFamily: fonts.medium }}>
              Talk to a counsellor
            </Text>
          </Pressable>
          {voice.isRecording ? (
            <RecordingBar durationMs={voice.durationMs} maxMs={MAX_RECORDING_MS} onCancel={() => void voice.cancel()} onSend={() => void finishRecording()} busy={voice.busy} />
          ) : (
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message UMMABot…"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={2000}
              style={styles.input}
              accessibilityLabel="Message"
            />
            {draft.trim() ? (
              <Pressable
                onPress={() => send(draft)}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Send message"
                style={[styles.send, sending && { opacity: 0.4 }]}
              >
                <Icon name="arrow-up" size={20} color={colors.textInverse} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void startRecording()}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Record a voice message"
                accessibilityHint="Speak to UMMABot in English or Somali"
                style={[styles.send, sending && { opacity: 0.4 }]}
              >
                <Icon name="mic" size={20} color={colors.textInverse} />
              </Pressable>
            )}
          </View>
          )}
          {draft.length > 1800 ? (
            <Text variant="caption" color="textMuted" align="right">
              {draft.length}/2000
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>

      {/* Conversation menu */}
      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Conversation"
        actions={[
          { label: 'New conversation', icon: 'edit', onPress: () => router.replace({ pathname: '/conversation/[id]', params: { id: 'new' } }) },
          { label: 'Request human support', icon: 'user-check', onPress: requestHuman },
          ...(sessionId
            ? [
                {
                  label: 'Rename',
                  icon: 'edit-3',
                  onPress: () => {
                    setRenameText(title);
                    setRenaming(true);
                  },
                },
                { label: 'Clear conversation', icon: 'slash', onPress: confirmClear },
                { label: 'Delete conversation', icon: 'trash-2', destructive: true, onPress: confirmDelete },
              ]
            : []),
          { label: 'Emergency support', icon: 'life-buoy', destructive: true, onPress: openCrisis },
        ]}
      />

      {/* Message actions */}
      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        actions={
          selected
            ? [
                { label: 'Copy text', icon: 'copy', onPress: () => void Clipboard.setStringAsync(selected.content).then(() => toast.success('Copied')) },
                ...(selected.role === 'assistant' && !selected.reported && !selected.id.startsWith('temp-')
                  ? [{ label: 'Report this response', icon: 'flag', destructive: true, onPress: () => setReportFor(selected) }]
                  : []),
              ]
            : []
        }
      />

      {/* Report reasons */}
      <ActionSheet
        visible={!!reportFor}
        onClose={() => setReportFor(null)}
        title="Why are you reporting this response?"
        actions={REPORT_REASONS.map((r) => ({ label: r, onPress: () => void report(r) }))}
      />

      {/* Rename */}
      <ActionSheet visible={renaming} onClose={() => setRenaming(false)} title="Rename conversation">
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
          <Input value={renameText} onChangeText={setRenameText} maxLength={60} autoFocus />
          <Button title="Save" onPress={saveRename} />
        </View>
      </ActionSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerTitle: { flex: 1, alignItems: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', marginTop: spacing.md },
  composerWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.xs,
  },
  humanLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 130,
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
