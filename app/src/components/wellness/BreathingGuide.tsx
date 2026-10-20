import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button, Text } from '@/components/ui';
import { colors, spacing } from '@/theme';

const PHASES = ['Inhale', 'Hold', 'Exhale', 'Rest'] as const;
const HINTS = ['Breathe in slowly through your nose', 'Hold gently', 'Breathe out slowly', 'Rest'];

/**
 * Visual breathing guide. The circle expands on inhale and contracts on
 * exhale; hold and rest keep it still. Haptic tick at each phase change.
 */
export function BreathingGuide({ pattern, totalCycles, onComplete }: { pattern: [number, number, number, number]; totalCycles: number; onComplete: () => void }) {
  const [running, setRunning] = useState(false);
  const [state, setState] = useState({ phase: 0, remaining: pattern[0], cycle: 1, finished: false });
  const { phase, remaining, cycle } = state;
  const scale = useSharedValue(0.55);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!running) return;
    const dur = pattern[phase] * 1000;
    if (phase === 0) scale.value = withTiming(1, { duration: dur, easing: Easing.inOut(Easing.quad) });
    if (phase === 2) scale.value = withTiming(0.55, { duration: dur, easing: Easing.inOut(Easing.quad) });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }, [phase, running, pattern, scale]);

  // Pure tick: advances the countdown, phase and cycle.
  useEffect(() => {
    if (!running) return;
    timer.current = setInterval(() => {
      setState((s) => {
        if (s.finished) return s;
        if (s.remaining > 1) return { ...s, remaining: s.remaining - 1 };
        let n = (s.phase + 1) % 4;
        while (pattern[n] === 0) n = (n + 1) % 4; // skip zero-length phases
        if (n === 0 && s.cycle >= totalCycles) return { ...s, finished: true };
        return { phase: n, remaining: pattern[n], cycle: n === 0 ? s.cycle + 1 : s.cycle, finished: false };
      });
    }, 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [running, pattern, totalCycles]);

  useEffect(() => {
    if (!state.finished) return;
    setRunning(false);
    const t = setTimeout(onComplete, 300);
    return () => clearTimeout(t);
  }, [state.finished, onComplete]);

  const circle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const reset = () => {
    setRunning(false);
    setState({ phase: 0, remaining: pattern[0], cycle: 1, finished: false });
    scale.value = withTiming(0.55, { duration: 400 });
  };

  return (
    <View style={styles.root}>
      <View style={styles.stage} accessible accessibilityLiveRegion="polite" accessibilityLabel={running ? `${PHASES[phase]}, ${remaining}` : 'Breathing guide, paused'}>
        <View style={styles.ring} />
        <Animated.View style={[styles.circle, circle]} />
        <View style={styles.center}>
          <Text variant="title" color="textInverse">
            {running ? PHASES[phase] : 'Ready'}
          </Text>
          {running ? (
            <Text variant="display" color="textInverse">
              {remaining}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="body" color="textSecondary" align="center" style={{ minHeight: 22 }}>
        {running ? HINTS[phase] : `${pattern.filter(Boolean).join(' · ')} seconds · ${totalCycles} cycles`}
      </Text>
      <Text variant="caption" color="textMuted">
        Cycle {cycle} of {totalCycles}
      </Text>
      <View style={styles.legend}>
        {PHASES.map((p, i) =>
          pattern[i] ? (
            <View key={p} style={[styles.legendItem, running && phase === i && styles.legendActive]}>
              <Text variant="caption" color={running && phase === i ? 'primary' : 'textMuted'}>
                {p} {pattern[i]}s
              </Text>
            </View>
          ) : null,
        )}
      </View>
      <View style={styles.actions}>
        <Button title={running ? 'Pause' : cycle > 1 || phase > 0 ? 'Resume' : 'Start'} icon={running ? 'pause' : 'play'} onPress={() => setRunning((r) => !r)} />
        {cycle > 1 || phase > 0 ? <Button title="Restart" variant="ghost" onPress={reset} /> : null}
      </View>
    </View>
  );
}

const SIZE = 240;
const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.md },
  stage: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.lg },
  ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 1.5, borderColor: colors.primarySoft },
  circle: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.primary },
  center: { alignItems: 'center' },
  legend: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  legendItem: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.surfaceMuted },
  legendActive: { backgroundColor: colors.primarySoft },
  actions: { alignSelf: 'stretch', gap: spacing.xs, marginTop: spacing.md },
});
