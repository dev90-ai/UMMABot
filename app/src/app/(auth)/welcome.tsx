import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/Logo';
import { Button, Icon, Text } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, spacing } from '@/theme';

const PAGES = [
  {
    icon: 'message-circle',
    eyebrow: 'Welcome to UMMABot',
    title: 'Support for your wellbeing, whenever you need it',
    body: 'Talk things through with an AI assistant, track how you are feeling, explore guided exercises and resources, and connect with UMMA University counsellors.',
    points: ['Private, judgement-free conversations', 'Wellbeing check-ins and mood tracking', 'Direct counselling requests'],
  },
  {
    icon: 'cpu',
    eyebrow: 'How AI support works',
    title: 'A supportive assistant — not a clinician',
    body: 'UMMABot offers general wellbeing guidance and practical suggestions. It does not diagnose conditions or replace professional counselling.',
    points: ['Every message is checked by a safety system', 'Concerning conversations suggest human support', 'You can request a counsellor at any time'],
  },
  {
    icon: 'shield',
    eyebrow: 'Privacy and your data',
    title: 'You stay in control of your information',
    body: 'Your conversations, mood entries and journal are private to you. Administrators cannot read your conversations, and counsellors only see what you choose to share.',
    points: ['Data is encrypted in transit and at rest', 'Export or delete your data at any time', 'Turn off chat history whenever you like'],
  },
  {
    icon: 'life-buoy',
    eyebrow: 'When to seek professional help',
    title: 'Some moments need a person, right away',
    body: 'If you are in immediate danger, thinking about harming yourself, or feel unsafe, contact emergency services or the university counselling office immediately.',
    points: ['Emergency Support is available from every screen', 'University counsellors are here to help', 'Reaching out is a sign of strength'],
  },
];

export default function Welcome() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const { markOnboardingSeen } = useAuth();
  const last = page === PAGES.length - 1;

  const finish = async (to: '/login' | '/register') => {
    await markOnboardingSeen();
    router.replace(to);
  };

  const goTo = (i: number) => {
    scroller.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <LogoMark size={32} />
          <Text variant="subheading">UMMABot</Text>
        </View>
        {!last ? (
          <Pressable onPress={() => finish('/login')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Skip introduction">
            <Text variant="label" color="textSecondary">
              Skip
            </Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={styles.flex}
      >
        {PAGES.map((p, i) => (
          <ScrollView key={p.title} style={{ width }} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
            <Animated.View entering={FadeInDown.duration(400)} style={styles.iconWrap}>
              <Icon name={p.icon} size={30} color={colors.primary} />
            </Animated.View>
            <Text variant="overline" color="primary">
              {p.eyebrow}
            </Text>
            <Text variant="display" accessibilityRole="header">
              {p.title}
            </Text>
            <Text variant="body" color="textSecondary">
              {p.body}
            </Text>
            <View style={styles.points}>
              {p.points.map((pt) => (
                <View key={pt} style={styles.point}>
                  <View style={styles.check}>
                    <Icon name="check" size={13} color={colors.primary} />
                  </View>
                  <Text variant="secondary" style={styles.flex}>
                    {pt}
                  </Text>
                </View>
              ))}
            </View>
            {i === PAGES.length - 1 ? (
              <Pressable onPress={() => router.push('/crisis')} style={styles.crisisLink} accessibilityRole="link">
                <Icon name="phone-call" size={16} color={colors.danger} />
                <Text variant="label" color="danger">
                  View emergency support contacts
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots} accessibilityLabel={`Step ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
          ))}
        </View>
        {last ? (
          <>
            <Button title="Create account" onPress={() => finish('/register')} />
            <Button title="I already have an account" variant="ghost" onPress={() => finish('/login')} />
          </>
        ) : (
          <Button title="Continue" iconRight="arrow-right" onPress={() => goTo(page + 1)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl, height: 56 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  page: { paddingHorizontal: spacing.xxl, paddingTop: spacing.xxxl, gap: spacing.lg },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  points: { gap: spacing.md, marginTop: spacing.sm },
  point: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  crisisLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  bottom: { paddingHorizontal: spacing.xl, gap: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: spacing.md },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  dotActive: { width: 20, backgroundColor: colors.primary },
});
