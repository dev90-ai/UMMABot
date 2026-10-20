import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { LogoMark } from '@/components/brand/Logo';
import { Button, Icon, Text } from '@/components/ui';
import { useResources } from '@/hooks/queries';
import { formatMessageTime } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';
import type { ChatMessage } from '@/types/domain';

/** Renders "• item" lines as an indented list; everything else as paragraphs. */
function FormattedText({ text, inverse }: { text: string; inverse?: boolean }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <View style={{ gap: spacing.sm }}>
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        return (
          <View key={i} style={{ gap: 4 }}>
            {lines.map((line, j) => {
              const bullet = /^\s*[•*-]\s+/.test(line);
              const content = line.replace(/^\s*[•*-]\s+/, '');
              return bullet ? (
                <View key={j} style={styles.bulletRow}>
                  <Text variant="body" color={inverse ? 'textInverse' : 'textMuted'}>
                    •
                  </Text>
                  <Text variant="body" color={inverse ? 'textInverse' : 'text'} style={{ flex: 1 }} selectable>
                    {content}
                  </Text>
                </View>
              ) : (
                <Text key={j} variant="body" color={inverse ? 'textInverse' : 'text'} selectable>
                  {content}
                </Text>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

export function MessageBubble({
  message,
  onLongPress,
  onSpeak,
  speaking,
  onOpenResource,
}: {
  message: ChatMessage;
  onLongPress?: () => void;
  onSpeak?: () => void;
  speaking?: boolean;
  onOpenResource?: (id: string) => void;
}) {
  const mine = message.role === 'user';
  const resources = useResources();
  const suggested = (message.resourceIds ?? []).map((id) => resources.data?.find((r) => r.id === id)).filter(Boolean);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.row, mine ? styles.rowMine : styles.rowBot]}>
      {!mine ? (
        <View style={styles.avatar}>
          <LogoMark size={28} />
        </View>
      ) : null}
      <View style={{ maxWidth: '84%', gap: 4, alignItems: mine ? 'flex-end' : 'flex-start' }}>
        <Pressable
          onLongPress={onLongPress}
          delayLongPress={300}
          accessibilityRole="text"
          accessibilityLabel={`${mine ? 'You' : 'UMMABot'}: ${message.content}`}
          accessibilityHint={onLongPress ? 'Long press for options' : undefined}
          style={[styles.bubble, mine ? styles.mine : styles.bot]}
        >
          <FormattedText text={message.content} inverse={mine} />
        </Pressable>
        {suggested.length && onOpenResource ? (
          <View style={styles.resources}>
            {suggested.map((r) => (
              <Pressable
                key={r!.id}
                onPress={() => onOpenResource(r!.id)}
                accessibilityRole="link"
                accessibilityLabel={`Suggested resource: ${r!.title}`}
                style={({ pressed }) => [styles.resourceChip, pressed && { opacity: 0.8 }]}
              >
                <Icon name="book-open" size={13} color={colors.primary} />
                <Text variant="caption" color="primary" numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Inter_600SemiBold' }}>
                  {r!.title}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.meta}>
          {message.fromVoice ? <Icon name="mic" size={11} color={colors.textMuted} /> : null}
          <Text variant="caption" color="textMuted">
            {message.fromVoice ? 'Voice · ' : ''}
            {formatMessageTime(message.createdAt)}
          </Text>
          {onSpeak ? (
            <Pressable onPress={onSpeak} hitSlop={10} accessibilityRole="button" accessibilityLabel={speaking ? 'Stop reading aloud' : 'Read this reply aloud'} style={styles.speakBtn}>
              <Icon name={speaking ? 'volume-x' : 'volume-2'} size={14} color={speaking ? colors.primary : colors.textMuted} />
              <Text variant="caption" color={speaking ? 'primary' : 'textMuted'}>
                {speaking ? 'Stop' : 'Listen'}
              </Text>
            </Pressable>
          ) : null}
          {message.reported ? (
            <>
              <Icon name="flag" size={11} color={colors.textMuted} />
              <Text variant="caption" color="textMuted">
                Reported
              </Text>
            </>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}

function Dot({ delay }: { delay: number }) {
  const o = useSharedValue(0.3);
  useEffect(() => {
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 350 }), withTiming(0.3, { duration: 350 })), -1));
  }, [delay, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, style]} />;
}

export function TypingIndicator() {
  return (
    <View style={[styles.row, styles.rowBot]} accessibilityLabel="UMMABot is typing" accessibilityLiveRegion="polite">
      <View style={styles.avatar}>
        <LogoMark size={28} />
      </View>
      <View style={[styles.bubble, styles.bot, styles.typing]}>
        <Dot delay={0} />
        <Dot delay={150} />
        <Dot delay={300} />
      </View>
    </View>
  );
}

/** Shown in place of the text box while a voice message is being recorded. */
export function RecordingBar({ durationMs, maxMs, onCancel, onSend, busy }: { durationMs: number; maxMs: number; onCancel: () => void; onSend: () => void; busy: boolean }) {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(0.35, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
  }, [pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const secs = Math.floor(durationMs / 1000);
  const left = Math.max(0, Math.ceil((maxMs - durationMs) / 1000));
  return (
    <View style={styles.recBar} accessibilityLiveRegion="polite" accessibilityLabel={`Recording, ${secs} seconds`}>
      <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel recording" style={styles.recIcon}>
        <Icon name="trash-2" size={18} color={colors.danger} />
      </Pressable>
      <Animated.View style={[styles.recDot, dot]} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyMedium">
          Recording 0:{String(secs).padStart(2, '0')}
        </Text>
        <Text variant="caption" color="textMuted">
          {left <= 10 ? `${left}s left` : 'Speak in English or Somali'}
        </Text>
      </View>
      <Pressable onPress={onSend} disabled={busy} accessibilityRole="button" accessibilityLabel="Send voice message" style={[styles.recSend, busy && { opacity: 0.5 }]}>
        <Icon name="arrow-up" size={20} color={colors.textInverse} />
      </Pressable>
    </View>
  );
}

export function ConcernBanner({ onRequest, onDismiss }: { onRequest: () => void; onDismiss: () => void }) {
  return (
    <Animated.View entering={FadeIn} style={[styles.banner, { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder }]}>
      <View style={styles.bannerHead}>
        <Icon name="heart" size={18} color={colors.warning} />
        <Text variant="subheading" style={{ flex: 1 }}>
          Would talking to a counsellor help?
        </Text>
      </View>
      <Text variant="secondary" color="textSecondary">
        It sounds like things have been really difficult. University counsellors are trained to help, and the service is free and confidential.
      </Text>
      <View style={styles.bannerActions}>
        <Button title="Book counselling" size="sm" onPress={onRequest} fullWidth={false} />
        <Button title="Not now" size="sm" variant="ghost" onPress={onDismiss} fullWidth={false} />
      </View>
    </Animated.View>
  );
}

export function CrisisBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <Animated.View entering={FadeIn} style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }]}>
      <View style={styles.bannerHead}>
        <Icon name="life-buoy" size={18} color={colors.danger} />
        <Text variant="subheading" color="danger" style={{ flex: 1 }}>
          Immediate support is available
        </Text>
      </View>
      <Text variant="secondary" color="textSecondary">
        If you are in danger or might harm yourself, please contact emergency services or the university counsellor now.
      </Text>
      <Button title="Open Immediate Support" variant="danger" size="sm" icon="phone-call" onPress={onOpen} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs + 2, paddingHorizontal: spacing.lg },
  rowMine: { justifyContent: 'flex-end' },
  rowBot: { justifyContent: 'flex-start', alignItems: 'flex-start' },
  avatar: { marginTop: 2 },
  bubble: { paddingHorizontal: spacing.lg - 2, paddingVertical: spacing.md - 1, borderRadius: radius.lg },
  mine: { backgroundColor: colors.brand, borderBottomRightRadius: 6 },
  bot: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderTopLeftRadius: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  speakBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: spacing.sm },
  resources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '100%' },
  resourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 260,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  recBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 50 },
  recIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recSend: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  bulletRow: { flexDirection: 'row', gap: spacing.sm, paddingRight: spacing.xs },
  typing: { flexDirection: 'row', gap: 5, paddingVertical: spacing.md + 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textMuted },
  banner: { marginHorizontal: spacing.lg, marginVertical: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, gap: spacing.md },
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bannerActions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
