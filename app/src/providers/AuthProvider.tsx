import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { config } from '@/config';
import { clearQueryCache } from '@/hooks/useQuery';
import { logger } from '@/lib/logger';
import type { RegisterInput } from '@/lib/validation';
import { api } from '@/services/api';
import { cancelAllLocalReminders } from '@/services/localNotifications';
import type { Profile } from '@/types/domain';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: Status;
  profile: Profile | null;
  onboardingSeen: boolean;
  markOnboardingSeen: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<Profile>;
  signUp: (input: RegisterInput) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: (reason?: 'user' | 'idle') => Promise<void>;
  setProfile: (p: Profile) => void;
  refreshProfile: () => Promise<void>;
  lastSignOutReason: 'user' | 'idle' | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ONBOARDING_KEY = 'ummabot.onboarding.seen';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [onboardingSeen, setOnboardingSeen] = useState(false);
  const [lastSignOutReason, setReason] = useState<AuthContextValue['lastSignOutReason']>(null);
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [seen, restored] = await Promise.all([AsyncStorage.getItem(ONBOARDING_KEY), api.auth.restore()]);
        setOnboardingSeen(seen === '1');
        setProfileState(restored);
        setStatus(restored ? 'signedIn' : 'signedOut');
      } catch (err) {
        logger.error('auth.restore_failed', { err: err as Error });
        setStatus('signedOut');
      }
    })();
  }, []);

  const signOut = useCallback(async (reason: 'user' | 'idle' = 'user') => {
    try {
      await api.auth.signOut();
    } catch (err) {
      logger.warn('auth.sign_out_failed', { err: err as Error });
    }
    clearQueryCache();
    await cancelAllLocalReminders();
    setReason(reason);
    setProfileState(null);
    setStatus('signedOut');
  }, []);

  // Auto sign-out after a period in the background (protects sensitive data on shared/lost phones).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background') backgroundedAt.current = Date.now();
      if (next === 'active' && backgroundedAt.current) {
        const idleMin = (Date.now() - backgroundedAt.current) / 60000;
        backgroundedAt.current = null;
        if (status === 'signedIn' && idleMin >= config.sessionIdleTimeoutMin) void signOut('idle');
      }
    });
    return () => sub.remove();
  }, [status, signOut]);

  const signIn = useCallback(async (email: string, password: string) => {
    const p = await api.auth.signIn(email, password);
    clearQueryCache();
    setReason(null);
    setProfileState(p);
    setStatus('signedIn');
    return p;
  }, []);

  const signUp = useCallback(async (input: RegisterInput) => {
    const { profile: p, needsEmailConfirmation } = await api.auth.signUp(input);
    if (p && !needsEmailConfirmation) {
      clearQueryCache();
      setProfileState(p);
      setStatus('signedIn');
    }
    return { needsEmailConfirmation };
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      setProfileState(await api.profile.get());
    } catch (err) {
      logger.warn('auth.refresh_failed', { err: err as Error });
    }
  }, []);

  const markOnboardingSeen = useCallback(async () => {
    setOnboardingSeen(true);
    await AsyncStorage.setItem(ONBOARDING_KEY, '1');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      profile,
      onboardingSeen,
      markOnboardingSeen,
      signIn,
      signUp,
      signOut,
      setProfile: setProfileState,
      refreshProfile,
      lastSignOutReason,
    }),
    [status, profile, onboardingSeen, markOnboardingSeen, signIn, signUp, signOut, refreshProfile, lastSignOutReason],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/**
 * For screens that are only reachable while signed in. Returns the last known
 * profile during the brief sign-out transition so unmounting screens never crash.
 */
export function useProfile(): Profile {
  const { profile } = useAuth();
  const last = useRef(profile);
  if (profile) last.current = profile;
  if (!last.current) throw new Error('useProfile called while signed out');
  return last.current;
}
