import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import { colors, spacing } from '@/theme';
import { LogoMark } from './Logo';

/** Branded launch screen shown while fonts load and the session is restored. */
export function BrandSplash() {
  return (
    <View style={styles.root} accessibilityLabel="UMMABot, AI-Powered Mental Health Support. Loading.">
      <StatusBar style="light" />
      <Animated.View entering={FadeIn.duration(400)}>
        <LogoMark size={88} variant="inverse" />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(150).duration(450)} style={styles.text}>
        <Text variant="display" style={styles.title}>
          UMMABot
        </Text>
        <Text variant="secondary" style={styles.subtitle}>
          AI-Powered Mental Health Support
        </Text>
      </Animated.View>
      <Animated.View entering={FadeIn.delay(450).duration(500)} style={styles.footer}>
        <Text variant="caption" style={styles.footerText}>
          UMMA University · Student Wellbeing
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  text: { alignItems: 'center', gap: spacing.xs },
  title: { color: colors.textInverse, fontSize: 32, lineHeight: 38 },
  subtitle: { color: 'rgba(255,255,255,0.78)', letterSpacing: 0.2 },
  footer: { position: 'absolute', bottom: 48 },
  footerText: { color: 'rgba(255,255,255,0.55)', letterSpacing: 0.4 },
});
