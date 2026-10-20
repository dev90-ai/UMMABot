import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Key-value storage backed by the device keychain/keystore (expo-secure-store).
 * SecureStore values are limited to ~2KB, so larger values (e.g. Supabase
 * sessions) are split into chunks. On web, falls back to AsyncStorage.
 */
const CHUNK = 1800;
const isWeb = Platform.OS === 'web';
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safeKey(key);
    if (isWeb) return AsyncStorage.getItem(k);
    const countRaw = await SecureStore.getItemAsync(`${k}__n`);
    if (!countRaw) return SecureStore.getItemAsync(k);
    const count = Number(countRaw);
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`${k}__${i}`);
      if (part == null) return null;
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const k = safeKey(key);
    if (isWeb) return AsyncStorage.setItem(k, value);
    await this.removeItem(key);
    if (value.length <= CHUNK) {
      await SecureStore.setItemAsync(k, value);
      return;
    }
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i++) {
      await SecureStore.setItemAsync(`${k}__${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(`${k}__n`, String(count));
  },

  async removeItem(key: string): Promise<void> {
    const k = safeKey(key);
    if (isWeb) return AsyncStorage.removeItem(k);
    const countRaw = await SecureStore.getItemAsync(`${k}__n`);
    if (countRaw) {
      for (let i = 0; i < Number(countRaw); i++) await SecureStore.deleteItemAsync(`${k}__${i}`);
      await SecureStore.deleteItemAsync(`${k}__n`);
    }
    await SecureStore.deleteItemAsync(k);
  },
};
