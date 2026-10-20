import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Text } from '@/components/ui';
import { colors, spacing } from '@/theme';

export interface BarDatum {
  label: string;
  value: number;
}

const H = 170;
const PAD = { top: 22, bottom: 26, left: 4, right: 4 };

/** Column with a 4px rounded data-end and a square baseline. */
function columnPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  if (h <= 0) return '';
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Single-series column chart. Bars are capped at 24px wide; the maximum (or
 * tapped) column shows its value on the cap; everything else via tap.
 */
export function BarChart({ data, color = colors.primary, accessibilityLabel }: { data: BarDatum[]; color?: string; accessibilityLabel: string }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const slot = data.length ? plotW / data.length : 0;
  const barW = Math.min(24, slot * 0.6);
  const maxIdx = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const labelIdx = selected ?? maxIdx;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ height: H }}>
      {width > 0 ? (
        <>
          <Svg width={width} height={H}>
            <Line x1={PAD.left} x2={width - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke={colors.border} strokeWidth={1} />
            {data.map((d, i) => {
              const h = (d.value / max) * plotH;
              const x = PAD.left + i * slot + (slot - barW) / 2;
              return <Path key={`${i}-${d.label}`} d={columnPath(x, PAD.top + plotH - h, barW, h)} fill={color} opacity={selected == null || selected === i ? 1 : 0.35} />;
            })}
          </Svg>
          {data.map((d, i) => {
            const h = (d.value / max) * plotH;
            const cx = PAD.left + i * slot + slot / 2;
            return (
              <View key={`${i}-${d.label}`} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                {i === labelIdx && data.length ? (
                  <Text variant="caption" color="text" style={[styles.value, { left: cx - 30, top: PAD.top + plotH - h - 18 }]}>
                    {d.value}
                  </Text>
                ) : null}
                <Text variant="caption" color={i === selected ? 'text' : 'textMuted'} style={[styles.xLabel, { left: cx - 30, top: H - PAD.bottom + 8 }]} numberOfLines={1}>
                  {d.label}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${d.label}: ${d.value}`}
                  onPress={() => setSelected((s) => (s === i ? null : i))}
                  style={{ position: 'absolute', left: PAD.left + i * slot, width: slot, top: 0, bottom: 0 }}
                />
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

/** Horizontal bars for labelled categories; value at the bar tip. */
export function HBarChart({ data, color = colors.primary, accessibilityLabel }: { data: BarDatum[]; color?: string; accessibilityLabel: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: spacing.md }} accessible accessibilityLabel={accessibilityLabel}>
      {data.map((d, i) => (
        <View key={`${i}-${d.label}`} style={{ gap: 6 }}>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {d.label}
          </Text>
          <View style={styles.hRow}>
            <View style={[styles.hBar, { width: `${Math.max(2, (d.value / max) * 85)}%`, backgroundColor: color }]} />
            <Text variant="label" color="text">
              {d.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  value: { position: 'absolute', width: 60, textAlign: 'center', fontFamily: 'Inter_600SemiBold' },
  xLabel: { position: 'absolute', width: 60, textAlign: 'center', fontSize: 11 },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hBar: { height: 12, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
});
