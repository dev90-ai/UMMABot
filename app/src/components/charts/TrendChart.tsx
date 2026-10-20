import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Text } from '@/components/ui';
import { colors, spacing } from '@/theme';

export interface TrendPoint {
  label: string; // x-axis label (e.g. "Mon")
  detail: string; // tooltip label (e.g. "Mon 2 Oct")
  value: number | null; // null = no entry that day (breaks the line)
}

const H = 168;
const PAD = { top: 12, bottom: 26, left: 66, right: 12 };

/**
 * Single-series line chart for a 1–5 scale (mood). 2px line, 10% area wash,
 * r=4 end/selected dots with a 2px surface ring, hairline gridlines.
 * Tap anywhere to inspect the nearest day.
 */
export function TrendChart({
  points,
  min = 1,
  max = 5,
  tickLabels = { 1: 'Very low', 3: 'Okay', 5: 'Very good' },
  formatValue = (v: number) => v.toFixed(1),
  color = colors.primary,
  accessibilityLabel,
}: {
  points: TrendPoint[];
  min?: number;
  max?: number;
  tickLabels?: Record<number, string>;
  formatValue?: (v: number) => string;
  color?: string;
  accessibilityLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * plotH;

  const { line, area } = useMemo(() => {
    let l = '';
    let a = '';
    let segStart: number | null = null;
    let prev: number | null = null;
    points.forEach((p, i) => {
      if (p.value == null) {
        if (segStart != null && prev != null) a += `L${x(prev)},${y(min)}L${x(segStart)},${y(min)}Z`;
        segStart = null;
        prev = null;
        return;
      }
      const cmd = prev == null ? 'M' : 'L';
      l += `${cmd}${x(i)},${y(p.value)}`;
      a += `${cmd}${x(i)},${y(p.value)}`;
      if (segStart == null) segStart = i;
      prev = i;
    });
    if (segStart != null && prev != null) a += `L${x(prev)},${y(min)}L${x(segStart)},${y(min)}Z`;
    return { line: l, area: a };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width]);

  const lastIndex = useMemo(() => {
    for (let i = points.length - 1; i >= 0; i--) if (points[i].value != null) return i;
    return -1;
  }, [points]);

  const labelEvery = points.length > 10 ? Math.ceil(points.length / 6) : 1;
  const active = selected ?? null;

  const onPress = (e: GestureResponderEvent) => {
    if (!plotW || points.length === 0) return;
    const rel = (e.nativeEvent.locationX - PAD.left) / plotW;
    const idx = Math.round(Math.max(0, Math.min(1, rel)) * (points.length - 1));
    setSelected((s) => (s === idx ? null : idx));
  };

  const activePoint = active != null ? points[active] : null;

  return (
    <View>
      <View style={styles.tooltipRow}>
        <Text variant="caption" color="textSecondary">
          {activePoint
            ? `${activePoint.detail} · ${activePoint.value != null ? formatValue(activePoint.value) : 'No entry'}`
            : 'Tap the chart to see a day'}
        </Text>
      </View>
      <Pressable
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={onPress}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={{ height: H }}
      >
        {width > 0 ? (
          <Svg width={width} height={H}>
            {Object.keys(tickLabels).map((k) => (
              <Line key={k} x1={PAD.left} x2={width - PAD.right} y1={y(Number(k))} y2={y(Number(k))} stroke={colors.border} strokeWidth={1} />
            ))}
            {area ? <Path d={area} fill={color} opacity={0.1} /> : null}
            {line ? <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
            {/* Isolated single points (no neighbours) need a dot to be visible. */}
            {points.map((p, i) =>
              p.value != null && points[i - 1]?.value == null && points[i + 1]?.value == null && i !== active && i !== lastIndex ? (
                <Circle key={`iso-${i}`} cx={x(i)} cy={y(p.value)} r={3} fill={color} />
              ) : null,
            )}
            {active != null ? <Line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke={colors.borderStrong} strokeWidth={1} /> : null}
            {[lastIndex, active].map((i, k) =>
              i != null && i >= 0 && points[i]?.value != null ? (
                <Circle key={`dot-${k}`} cx={x(i)} cy={y(points[i].value!)} r={5} fill={color} stroke={colors.surface} strokeWidth={2} />
              ) : null,
            )}
          </Svg>
        ) : null}
        {/* Axis labels as native Text for crisp rendering & font scaling. */}
        {width > 0 &&
          Object.entries(tickLabels).map(([k, label]) => (
            <Text key={k} variant="caption" color="textMuted" style={[styles.yLabel, { top: y(Number(k)) - 8 }]} numberOfLines={1}>
              {label}
            </Text>
          ))}
        {width > 0 &&
          points.map((p, i) =>
            i % labelEvery === 0 || i === points.length - 1 ? (
              <Text
                key={i}
                variant="caption"
                color={i === active ? 'text' : 'textMuted'}
                style={[styles.xLabel, { left: x(i) - 20, top: H - PAD.bottom + 8 }]}
                numberOfLines={1}
              >
                {p.label}
              </Text>
            ) : null,
          )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltipRow: { minHeight: 18, marginBottom: spacing.xs },
  yLabel: { position: 'absolute', left: 0, width: PAD.left - 8, fontSize: 11 },
  xLabel: { position: 'absolute', width: 40, textAlign: 'center', fontSize: 11 },
});
