import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { UniversityBadge } from '@/components/brand/UniversityBadge';
import { Badge, Button, Card, DemoBadge, Icon, IconButton, IconCircle, Row, Screen, Section, SkeletonCard, Text } from '@/components/ui';
import { MoodSelector } from '@/components/wellness/MoodSelector';
import { CATEGORY_LABEL } from '@/data/resources';
import { MODE_LABEL, MOOD_LABEL } from '@/data/labels';
import { recommend, summarize, type WellbeingStatus } from '@/features/wellbeing';
import { useCheckins, useExams, useMoods, useMyAppointments, useNotifications, useResources } from '@/hooks/queries';
import { countdown, formatDateTime, formatLongDate, formatTime, greeting, weekdayShort } from '@/lib/dates';
import { useProfile } from '@/providers/AuthProvider';
import { getRecentResources } from '@/services/recent';
import { colors, radius, spacing } from '@/theme';

const STATUS_TONE: Record<WellbeingStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  Good: 'success',
  Moderate: 'warning',
  'Needs attention': 'danger',
  'Not enough data': 'neutral',
};

export default function Home() {
  const profile = useProfile();
  const moods = useMoods(30);
  const checkins = useCheckins();
  const appts = useMyAppointments();
  const notifications = useNotifications();
  const resources = useResources();
  const exams = useExams();
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      void getRecentResources(profile.id).then(setRecentIds);
    }, [profile.id]),
  );

  const summary = useMemo(() => summarize(moods.data ?? [], 7, checkins.data ?? []), [moods.data, checkins.data]);
  const rec = useMemo(() => recommend(summary, checkins.data?.[0]), [summary, checkins.data]);
  const next = appts.data?.find((a) => a.status === 'scheduled' && new Date(a.startsAt).getTime() > Date.now());
  const unread = notifications.data?.some((n) => !n.read);
  const nextExam = exams.data?.filter((e) => new Date(e.examAt).getTime() > Date.now()).sort((a, b) => a.examAt.localeCompare(b.examAt))[0];
  const recent = recentIds.map((id) => resources.data?.find((r) => r.id === id)).filter(Boolean).slice(0, 3);
  const firstName = profile.fullName.split(' ')[0];

  const refresh = () => {
    void moods.refetch();
    void checkins.refetch();
    void appts.refetch();
    void notifications.refetch();
  };

  return (
    <Screen onRefresh={refresh} refreshing={moods.refreshing}>
      <UniversityBadge subtitle="Student Wellbeing Portal" />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text variant="secondary" color="textSecondary">
            {formatLongDate()}
          </Text>
          <Text variant="display" accessibilityRole="header">
            {greeting()}, {firstName}
          </Text>
        </View>
        <IconButton icon="bell" label={unread ? 'Notifications, unread' : 'Notifications'} badge={unread} onPress={() => router.push('/notifications')} />
      </View>
      <DemoBadge />

      {/* Daily check-in */}
      <Animated.View entering={FadeInDown.duration(350)}>
        <Card style={{ gap: spacing.lg }}>
          <View style={{ gap: 2 }}>
            <Text variant="heading">How are you feeling today?</Text>
            <Text variant="secondary" color="textSecondary">
              {summary.todayEntry
                ? `You checked in at ${formatTime(summary.todayEntry.createdAt)} — ${MOOD_LABEL[summary.todayEntry.mood]}. Tap to add another.`
                : 'A quick check-in helps you notice patterns over time.'}
            </Text>
          </View>
          <MoodSelector value={summary.todayEntry?.mood ?? null} onChange={(m) => router.push({ pathname: '/mood', params: { mood: String(m) } })} compact />
        </Card>
      </Animated.View>

      {/* Talk to UMMABot */}
      <Pressable
        onPress={() => router.push('/conversation/new')}
        accessibilityRole="button"
        accessibilityLabel="Talk to UMMABot"
        style={({ pressed }) => [styles.botCard, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.botIcon}>
          <Icon name="message-circle" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="subheading" color="textInverse">
            Talk to UMMABot
          </Text>
          <Text variant="caption" style={{ color: 'rgba(255,255,255,0.75)' }}>
            Private, supportive conversation — any time.
          </Text>
        </View>
        <Icon name="arrow-right" size={20} color={colors.textInverse} />
      </Pressable>

      {/* Wellbeing status */}
      {moods.loading ? (
        <SkeletonCard lines={3} />
      ) : (
        <Card onPress={() => router.push('/wellness')} accessibilityLabel={`Your wellbeing. Current status ${summary.status}`} style={{ gap: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">Your Wellbeing</Text>
            <Badge label={summary.status} tone={STATUS_TONE[summary.status]} />
          </Row>
          <View style={styles.metrics}>
            {[
              { label: 'Mood', value: summary.moodLabel },
              { label: 'Stress', value: summary.stressLabel },
              { label: 'Sleep', value: summary.sleepLabel },
            ].map((m) => (
              <View key={m.label} style={styles.metric}>
                <Text variant="caption" color="textMuted">
                  {m.label}
                </Text>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {m.value}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color="textMuted">
            Based on your last 7 days · {summary.entries} {summary.entries === 1 ? 'entry' : 'entries'} · Not a medical assessment
          </Text>
        </Card>
      )}

      {/* Recommendation */}
      <Card style={{ gap: spacing.md }}>
        <Row>
          <IconCircle icon="feather" size={36} bg={colors.accentSoft} fg={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text variant="overline" color="textMuted">
              Today's recommendation
            </Text>
            <Text variant="subheading">{rec.title}</Text>
          </View>
        </Row>
        <Text variant="secondary" color="textSecondary">
          {rec.body}
        </Text>
        <Button
          title={rec.cta}
          variant="secondary"
          icon="play"
          size="sm"
          fullWidth={false}
          onPress={() => router.push(rec.exerciseId === 'ex-journal' ? '/journal' : `/exercise/${rec.exerciseId}`)}
        />
      </Card>

      {/* Next exam */}
      {nextExam ? (
        <Card onPress={() => router.push('/exam-mode')} accessibilityLabel={`Next exam ${nextExam.title}`} style={{ gap: spacing.xs }}>
          <Row>
            <IconCircle icon="book-open" size={36} bg={colors.primarySoft} fg={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text variant="overline" color="textMuted">
                Next exam · {countdown(nextExam.examAt).label}
              </Text>
              <Text variant="subheading" numberOfLines={1}>
                {nextExam.title}
              </Text>
              <Text variant="caption" color="textSecondary">
                {formatDateTime(nextExam.examAt)}
              </Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textMuted} />
          </Row>
        </Card>
      ) : null}

      {/* Explore */}
      <View style={styles.tiles}>
        {[
          { icon: 'users', label: 'Peer support', to: '/community' },
          { icon: 'book-open', label: 'Exam mode', to: '/exam-mode' },
          { icon: 'book', label: 'Support directory', to: '/support-directory' },
        ].map((x) => (
          <Pressable
            key={x.to}
            onPress={() => router.push(x.to as never)}
            accessibilityRole="button"
            accessibilityLabel={x.label}
            style={({ pressed }) => [styles.tile, pressed && { backgroundColor: colors.surfaceMuted }]}
          >
            <Icon name={x.icon} size={20} color={colors.primary} />
            <Text variant="caption" align="center" numberOfLines={2} style={{ color: colors.text }}>
              {x.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Appointment */}
      <Section title="Upcoming appointment">
        {appts.loading ? (
          <SkeletonCard lines={2} />
        ) : next ? (
          <Card onPress={() => router.push(`/counselling/${next.requestId}`)} accessibilityLabel="View appointment" style={{ gap: spacing.md }}>
            <Row>
              <View style={styles.dateBox}>
                <Text variant="caption" color="primary" style={{ fontFamily: 'Inter_600SemiBold' }}>
                  {weekdayShort(new Date(next.startsAt)).toUpperCase()}
                </Text>
                <Text variant="heading" color="primary">
                  {new Date(next.startsAt).getDate()}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subheading">Counselling Session</Text>
                <Text variant="secondary" color="textSecondary">
                  {formatDateTime(next.startsAt)} · {next.durationMin} min
                </Text>
                <Text variant="caption" color="textMuted">
                  {next.counsellorName} · {MODE_LABEL[next.mode]}
                </Text>
              </View>
            </Row>
            <Button title="View Appointment" variant="outline" size="sm" onPress={() => router.push(`/counselling/${next.requestId}`)} />
          </Card>
        ) : (
          <Card tone="muted" elevated={false} style={{ gap: spacing.md }}>
            <Text variant="secondary" color="textSecondary">
              No upcoming appointments. If you would like to talk with a university counsellor, you can book a confidential session.
            </Text>
            <Button title="Book counselling" variant="outline" size="sm" icon="calendar" fullWidth={false} onPress={() => router.push('/counselling/request')} />
          </Card>
        )}
      </Section>

      {/* Emergency */}
      <Card tone="danger" onPress={() => router.push('/crisis')} accessibilityLabel="Emergency support" elevated={false}>
        <Row>
          <Icon name="life-buoy" size={22} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <Text variant="subheading" color="danger">
              Emergency support
            </Text>
            <Text variant="caption" color="textSecondary">
              If you feel unsafe or at risk, get immediate help.
            </Text>
          </View>
          <Icon name="chevron-right" size={18} color={colors.danger} />
        </Row>
      </Card>

      {/* Recently used resources */}
      {recent.length ? (
        <Section title="Recently viewed" action="All resources" onAction={() => router.push('/resources')}>
          <View style={styles.listCard}>
            {recent.map((r, i) => (
              <Pressable
                key={r!.id}
                onPress={() => router.push(`/resource/${r!.id}`)}
                accessibilityRole="button"
                accessibilityLabel={r!.title}
                style={({ pressed }) => [styles.listRow, i < recent.length - 1 && styles.listBorder, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <Icon name="file-text" size={18} color={colors.textSecondary} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {r!.title}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {CATEGORY_LABEL[r!.category]} · {r!.readMinutes} min read
                  </Text>
                </View>
                <Icon name="chevron-right" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  botCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.brand,
  },
  botIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row', gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  metric: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  dateBox: { width: 52, height: 56, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  listCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  listBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
