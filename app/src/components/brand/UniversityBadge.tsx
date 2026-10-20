import { Image, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { colors, radius, spacing } from '@/theme';

const LOGO = require('../../../assets/brand/umma-university.png');

/** UMMA University emblem on a white plate (legible in light and dark mode). */
export function UmmaEmblem({ size = 56 }: { size?: number }) {
  return (
    <View
      style={[styles.plate, { width: size, height: size, borderRadius: size * 0.27 }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="UMMA University logo"
    >
      <Image source={LOGO} style={{ width: size * 0.78, height: size * 0.78 }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}

/** UMMA University identity strip shown at the top of each role's main page. */
export function UniversityBadge({ subtitle }: { subtitle: string }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={`UMMA University, ${subtitle}`}>
      <View style={styles.logoWrap}>
        <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="subheading" style={styles.name}>
          UMMA University
        </Text>
        <Text variant="caption" color="textSecondary">
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  // The emblem always sits on a white plate so its navy and blue stay legible in dark mode.
  logoWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 34, height: 34 },
  plate: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.primaryDark, letterSpacing: 0.2 },
});
