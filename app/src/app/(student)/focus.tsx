import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Button, InfoNote, Row, Screen, Segmented, Text } from '@/components/ui';
import { invalidate } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { useProfile } from '@/providers/AuthProvider';
import { api } from '@/services/api';
import { cancelReminder, notificationsSupported, scheduleOneOff } from '@/services/localNotifications';
import { colors, spacing } from '@/theme';

type Phase = 'focus' | 'break';
const PRESETS = { '25': { focus: 25, rest: 5, long: 15 }, '50': { focus: 50, rest: 10, long: 20 } } as const;
const SIZE = 240;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

/**
 * Pomodoro focus timer. Time is measured against a fixed end time so it stays
 * accurate in the background; with study-break reminders on, the phone
 * notifies the student when each phase ends.
 */
export default function Focus() {
  const profile = useProfile();
  const remindersOn = profile.preferences.notifications.studyBreakReminders && notificationsSupported();
  const [preset, setPreset] = useState<'25' | '50'>('25');
  const [phase, setPhase] = useState<Phase>('focus');
  const [cycle, setCycle] = useState(1);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(PRESETS['25'].focus * 60);
  const [completed, setCompleted] = useState(0);
  const reminderId = useRef<string | null>(null);

  const p = PRESETS[preset];
  const phaseSeconds = phase === 'focus' ? p.focus * 60 : (cycle % 4 === 0 ? p.long : p.rest) * 60;
  const running = endsAt !== null;

  useEffect(() => {
    if (!running) setRemaining(phaseSeconds);
  }, [phaseSeconds, running]);

  const scheduleEndReminder = async (seconds: number, ph: Phase) => {
    if (!remindersOn) return;
    reminderId.current = await scheduleOneOff(
      seconds,
      ph === 'focus' ? 'Time for a break' : 'Break is over',
      ph === 'focus' ? 'Nice work. Stand up, stretch and rest your eyes for a few minutes.' : 'Ready for the next focus block when you are.',
    );
  };

  const finishPhase = async () => {
    setEndsAt(null);
    reminderId.current = null;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (phase === 'focus') {
      setCompleted((c) => c + 1);
      try {
        await api.wellness.logActivity({ kind: 'focus', refId: null, durationMin: p.focus });
        invalidate('activities');
      } catch {
        // Logging is best-effort; never interrupt the timer.
      }
      toast.success('Focus block complete — take your break.');
      setPhase('break');
    } else {
      setCycle((c) => c + 1);
      setPhase('focus');
    }
  };

  // Tick from the end timestamp (accurate even after the app was in the background).
  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) void finishPhase();
    };
    tick();
    const t = setInterval(tick, 500);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(t);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  useEffect(() => () => void cancelReminder(reminderId.current), []);

  const start = () => {
    const secs = remaining > 0 ? remaining : phaseSeconds;
    setEndsAt(Date.now() + secs * 1000);
    void scheduleEndReminder(secs, phase);
  };
  const pause = () => {
    setEndsAt(null);
    void cancelReminder(reminderId.current);
    reminderId.current = null;
  };
  const reset = () => {
    pause();
    setPhase('focus');
    setCycle(1);
    setRemaining(p.focus * 60);
  };
  const skip = () => {
    pause();
    if (phase === 'focus') setPhase('break');
    else {
      setCycle((c) => c + 1);
      setPhase('focus');
    }
  };

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  const progress = 1 - remaining / phaseSeconds;
  const ringColor = phase === 'focus' ? colors.primary : colors.accent;

  return (
    <Screen header="Focus timer">
      <Segmented
        value={preset}
        onChange={(v) => {
          if (running) return toast.info('Pause the timer before changing the length.');
          setPreset(v);
          setPhase('focus');
          setRemaining(PRESETS[v].focus * 60);
        }}
        options={[
          { value: '25', label: '25 / 5 min' },
          { value: '50', label: '50 / 10 min' },
        ]}
      />

      <View style={styles.stage} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${phase === 'focus' ? 'Focus' : 'Break'}, ${mm} minutes ${ss} seconds left`}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.surfaceMuted} strokeWidth={STROKE} fill="none" />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={ringColor}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${CIRC} ${CIRC}`}
            strokeDashoffset={CIRC * (1 - progress)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <View style={styles.center}>
          <Text variant="overline" color={phase === 'focus' ? 'primary' : 'accent'}>
            {phase === 'focus' ? `Focus · block ${cycle}` : cycle % 4 === 0 ? 'Long break' : 'Short break'}
          </Text>
          <Text style={styles.time}>
            {mm}:{ss}
          </Text>
          <Text variant="caption" color="textMuted">
            {completed} block{completed === 1 ? '' : 's'} today
          </Text>
        </View>
      </View>

      <Button title={running ? 'Pause' : remaining < phaseSeconds ? 'Resume' : phase === 'focus' ? 'Start focus' : 'Start break'} icon={running ? 'pause' : 'play'} onPress={running ? pause : start} />
      <Row>
        <View style={{ flex: 1 }}>
          <Button title="Skip" variant="outline" size="sm" onPress={skip} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Reset" variant="ghost" size="sm" onPress={reset} />
        </View>
      </Row>

      <InfoNote icon={remindersOn ? 'bell' : 'bell-off'}>
        {remindersOn
          ? 'Study-break reminders are on: your phone will tell you when to take a break, even if you leave the app.'
          : notificationsSupported()
            ? 'Turn on study-break reminders in Profile → Notification settings to be reminded when each block ends.'
            : 'Break reminders need the installed UMMABot app. Keep this screen open to follow the timer.'}
      </InfoNote>
      <View style={{ gap: spacing.xs }}>
        <Text variant="label">Making the most of each block</Text>
        {['Pick one task before you start.', 'Silence notifications and put your phone out of reach.', 'On breaks, move, drink water and look away from screens.', 'After four blocks, take a longer rest.'].map((t) => (
          <Text key={t} variant="secondary" color="textSecondary">
            • {t}
          </Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center', width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md },
  center: { position: 'absolute', alignItems: 'center', gap: 2 },
  time: { fontFamily: 'Inter_700Bold', fontSize: 52, lineHeight: 60, color: colors.text, letterSpacing: -1 },
});
