import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Appearance, Platform } from 'react-native';

/**
 * Appearance preference (System / Light / Dark).
 *
 * Read SYNCHRONOUSLY at startup, before any StyleSheet is created, so every
 * screen is built with the right palette. Changing it saves the choice and
 * reloads the JS bundle; the session (keychain) and data (storage) persist,
 * and the user is returned to the screen they were on.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

const PREF_KEY = 'ummabot.themePreference';
const RETURN_KEY = 'ummabot.returnTo';

function readSync(key: string): string | null {
  try {
    if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

function writeSync(key: string, value: string | null) {
  try {
    if (Platform.OS === 'web') {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      return;
    }
    if (value === null) void SecureStore.deleteItemAsync(key);
    else SecureStore.setItem(key, value);
  } catch {
    // Preference is a convenience; never block the app on it.
  }
}

export function getThemePreference(): ThemePreference {
  const v = readSync(PREF_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function resolveScheme(pref: ThemePreference = getThemePreference()): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

/** Saves the preference and reloads so every screen re-renders with the new palette. */
export async function applyThemePreference(pref: ThemePreference, returnTo?: string) {
  writeSync(PREF_KEY, pref);
  if (returnTo) writeSync(RETURN_KEY, returnTo);
  await reloadApp();
}

export async function reloadApp() {
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  await reloadAppAsync('Appearance changed');
}

/** One-shot: the screen to reopen after an appearance reload. */
export function consumeReturnTo(): string | null {
  const v = readSync(RETURN_KEY);
  if (v) writeSync(RETURN_KEY, null);
  return v && v.startsWith('/') ? v : null;
}
