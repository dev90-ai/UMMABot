import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { Appearance, AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BrandSplash } from '@/components/brand/BrandSplash';
import { LogoMark } from '@/components/brand/Logo';
import { Button, Text, ToastHost } from '@/components/ui';
import { logger } from '@/lib/logger';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { colors, colorScheme, getThemePreference, isDark, spacing } from '@/theme';
import { reloadApp } from '@/theme/preference';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    logger.error('ui.crash', { err: error });
  }, [error]);
  return (
    <View style={styles.crash}>
      <LogoMark size={56} />
      <Text variant="title" align="center">
        Something went wrong
      </Text>
      <Text variant="secondary" color="textSecondary" align="center">
        The app hit an unexpected problem. Your data is safe. If you need urgent support, contact emergency services or the university counselling office.
      </Text>
      <Button title="Try again" onPress={retry} fullWidth={false} />
    </View>
  );
}

function RootNavigator() {
  const { status, profile } = useAuth();
  const role = status === 'signedIn' ? profile?.role : undefined;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'student'}>
        <Stack.Screen name="(student)" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'counsellor'}>
        <Stack.Screen name="counsellor" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'admin'}>
        <Stack.Screen name="admin" options={{ animation: 'fade' }} />
      </Stack.Protected>
      {/* Always reachable: crisis support must never be behind a login. */}
      <Stack.Screen name="crisis" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="support-directory" />
      <Stack.Screen name="legal/privacy" />
      <Stack.Screen name="legal/terms" />
    </Stack>
  );
}

/** Hides app content in the app switcher so private data is not captured in snapshots. */
function PrivacyShield() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setHidden(s !== 'active'));
    return () => sub.remove();
  }, []);
  if (!hidden) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.shield]}>
      <LogoMark size={72} />
    </View>
  );
}

/** In "System" appearance mode, follow OS light/dark changes (rebuilds styles via a quick reload). */
function useFollowSystemAppearance() {
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const visible = () => AppState.currentState === 'active' && (typeof document === 'undefined' || document.visibilityState === 'visible');
    // Appearance events can fire while the app/page is being hidden; act only on a settled,
    // visible change, otherwise a reload could cancel navigation or interrupt backgrounding.
    const sub = Appearance.addChangeListener(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (getThemePreference() !== 'system' || !visible()) return;
        const now = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
        if (now !== colorScheme) void reloadApp();
      }, 400);
    });
    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, []);
}

function AppShell() {
  const { status } = useAuth();
  const [minSplashDone, setMinSplashDone] = useState(false);
  useFollowSystemAppearance();

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
    const t = setTimeout(() => setMinSplashDone(true), 1100);
    return () => clearTimeout(t);
  }, []);

  const ready = status !== 'loading' && minSplashDone;
  return (
    <>
      {ready ? <RootNavigator /> : <BrandSplash />}
      <ToastHost />
      <PrivacyShield />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  crash: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.lg, backgroundColor: colors.background },
  shield: { backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', zIndex: 2000 },
});
