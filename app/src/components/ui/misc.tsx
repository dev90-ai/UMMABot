import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { config } from '@/config';
import { colors, radius, spacing } from '@/theme';
import { Button } from './Button';
import { Icon, Text } from './Text';

/* ---------- Badge ---------- */

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONE: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
  primary: { bg: colors.primarySoft, fg: colors.primary },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  info: { bg: colors.infoSoft, fg: colors.info },
};

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: string }) {
  const t = TONE[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={12} color={t.fg} /> : null}
      <Text variant="caption" style={{ color: t.fg, fontFamily: 'Inter_600SemiBold' }}>
        {label}
      </Text>
    </View>
  );
}

export function DemoBadge() {
  if (!config.isDemoMode) return null;
  return <Badge label="Demo data" tone="warning" icon="info" />;
}

/* ---------- Chip ---------- */

export function Chip({
  label,
  selected,
  onPress,
  icon,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : null,
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={15} color={selected ? colors.textInverse : colors.textSecondary} /> : null}
      <Text variant="label" style={{ color: selected ? colors.textInverse : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

/* ---------- Avatar ---------- */

export function initials(name: string) {
  return name
    .replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ name, size = 44, tone = 'primary' }: { name: string; size?: number; tone?: 'primary' | 'muted' }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone === 'primary' ? colors.primarySoft : colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text variant={size > 50 ? 'heading' : 'label'} style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function IconCircle({ icon, size = 40, bg = colors.primarySoft, fg = colors.primary }: { icon: string; size?: number; bg?: string; fg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.48} color={fg} />
    </View>
  );
}

/* ---------- Section ---------- */

export function Section({
  title,
  action,
  onAction,
  children,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: spacing.md }, style]}>
      <View style={styles.sectionHead}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={action}>
            <Text variant="label" color="primary">
              {action}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/* ---------- List rows (settings) ---------- */

export function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.group, style]}>{children}</View>;
}

export function ListItem({
  icon,
  title,
  subtitle,
  value,
  onPress,
  danger,
  right,
  last,
  iconColor,
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: ReactNode;
  last?: boolean;
  iconColor?: string;
}) {
  const inner = (
    <View style={[styles.row, !last && styles.rowBorder]}>
      {icon ? <Icon name={icon} size={19} color={danger ? colors.danger : (iconColor ?? colors.textSecondary)} /> : null}
      <View style={styles.flex}>
        <Text variant="bodyMedium" color={danger ? 'danger' : 'text'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted" style={{ marginTop: 1 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="secondary" color="textMuted">
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && !right ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </View>
  );
  if (!onPress) return inner;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={subtitle} style={({ pressed }) => pressed && { backgroundColor: colors.surfaceMuted }}>
      {inner}
    </Pressable>
  );
}

export function ToggleItem({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  last,
  disabled,
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  last?: boolean;
  disabled?: boolean;
}) {
  return (
    <ListItem
      icon={icon}
      title={title}
      subtitle={subtitle}
      last={last}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          accessibilityLabel={title}
          trackColor={{ true: colors.primaryMid, false: colors.borderStrong }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.borderStrong}
        />
      }
    />
  );
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, active && styles.segmentActive]}
          >
            <Text variant="label" color={active ? 'text' : 'textSecondary'} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Empty / error / loading ---------- */

export function EmptyState({
  icon = 'inbox',
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <IconCircle icon={icon} size={52} bg={colors.surfaceMuted} fg={colors.textMuted} />
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {description ? (
        <Text variant="secondary" color="textSecondary" align="center" style={{ maxWidth: 300 }}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} variant="secondary" size="sm" fullWidth={false} style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <EmptyState icon="cloud-off" title="Couldn't load this" description={message} actionLabel={onRetry ? 'Try again' : undefined} onAction={onRetry} />;
}

export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);
  const anim = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: colors.border }, anim, style]} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View style={[styles.group, { padding: spacing.lg, gap: spacing.md }]} accessibilityLabel="Loading" accessible>
      <Skeleton height={18} width="55%" />
      {Array.from({ length: lines - 1 }).map((_, i) => (
        <Skeleton key={i} height={12} width={i % 2 ? '70%' : '90%'} />
      ))}
    </View>
  );
}

/* ---------- Misc ---------- */

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

export function ProgressBar({ value, color = colors.primary }: { value: number; color?: string }) {
  return (
    <View
      style={styles.progressTrack}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    >
      <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

export function StatTile({ label, value, icon, hint, tone = 'primary' }: { label: string; value: string | number; icon?: string; hint?: string; tone?: Tone }) {
  const t = TONE[tone];
  return (
    <View style={[styles.group, styles.stat]} accessible accessibilityLabel={`${label}: ${value}${hint ? ', ' + hint : ''}`}>
      <View style={styles.statHead}>
        {icon ? (
          <View style={[styles.statIcon, { backgroundColor: t.bg }]}>
            <Icon name={icon} size={15} color={t.fg} />
          </View>
        ) : null}
        <Text variant="caption" color="textSecondary" numberOfLines={2} style={styles.flex}>
          {label}
        </Text>
      </View>
      <Text variant="title">{value}</Text>
      {hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export interface Metric {
  label: string;
  value: string | number;
  icon: string;
  tone?: Tone;
  hint?: string;
}

/**
 * Key figures in a single panel: one card split into a two-column grid by
 * hairline dividers (instead of separate boxed tiles). Each cell has a slim
 * colour accent, a tinted icon, a large figure and its label.
 */
export function MetricGrid({ items }: { items: Metric[] }) {
  const rows: Metric[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={styles.metricPanel}>
      {rows.map((row, r) => (
        <View key={r} style={[styles.metricRow, r < rows.length - 1 && styles.metricRowBorder]}>
          {row.map((m, c) => {
            const t = TONE[m.tone ?? 'primary'];
            return (
              <View
                key={m.label}
                style={[styles.metricCell, c === 0 && row.length > 1 && styles.metricCellBorder]}
                accessible
                accessibilityLabel={`${m.label}: ${m.value}${m.hint ? ', ' + m.hint : ''}`}
              >
                <View style={[styles.metricAccent, { backgroundColor: t.fg }]} />
                <View style={styles.metricHead}>
                  <View style={[styles.metricIcon, { backgroundColor: t.bg }]}>
                    <Icon name={m.icon} size={14} color={t.fg} />
                  </View>
                  <Text variant="caption" color="textSecondary" numberOfLines={2} style={styles.flex}>
                    {m.label}
                  </Text>
                </View>
                <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
                  {m.value}
                </Text>
                {m.hint ? (
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {m.hint}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {row.length === 1 ? <View style={styles.metricCell} /> : null}
        </View>
      ))}
    </View>
  );
}

export function InfoNote({ icon = 'info', children, tone = 'neutral' }: { icon?: string; children: ReactNode; tone?: Tone }) {
  const t = TONE[tone];
  return (
    <View style={[styles.note, { backgroundColor: t.bg }]}>
      <Icon name={icon} size={16} color={t.fg} style={{ marginTop: 2 }} />
      <Text variant="caption" color="textSecondary" style={styles.flex}>
        {children}
      </Text>
    </View>
  );
}

export function Row({ children, gap = spacing.md, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md + 2,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    minHeight: 56,
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 3,
  },
  segmentItem: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 1 },
  segmentActive: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.lg },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  stat: { flex: 1, padding: spacing.lg, gap: spacing.xs, minWidth: 140 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  statIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  metricPanel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  metricRow: { flexDirection: 'row' },
  metricRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  metricCell: { flex: 1, paddingVertical: spacing.lg, paddingLeft: spacing.lg + 4, paddingRight: spacing.md, gap: 6 },
  metricCellBorder: { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.border },
  metricAccent: { position: 'absolute', left: 0, top: spacing.lg, bottom: spacing.lg, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  metricHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  metricIcon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  metricValue: { fontFamily: 'Inter_700Bold', fontSize: 26, lineHeight: 32, color: colors.text, letterSpacing: -0.5 },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
