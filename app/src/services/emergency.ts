import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking } from 'react-native';

import { OFFLINE_EMERGENCY_CONTACTS } from '@/data/defaults';
import { logger } from '@/lib/logger';
import { secureStorage } from '@/lib/secureStorage';
import { api } from '@/services/api';
import type { EmergencyContact } from '@/types/domain';

const CACHE_KEY = 'ummabot.emergencyContacts';
const TRUSTED_KEY = 'ummabot.trustedContact';

/**
 * Emergency contacts must ALWAYS be available, even offline or signed out:
 * server → last cached copy → national lines only (university numbers live in the database).
 */
export async function loadEmergencyContacts(): Promise<{ contacts: EmergencyContact[]; source: 'live' | 'cached' | 'default' }> {
  try {
    const contacts = await api.content.listEmergencyContacts();
    if (contacts.length) {
      void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(contacts)).catch(() => undefined);
      return { contacts, source: 'live' };
    }
  } catch (err) {
    logger.warn('emergency.load_failed', { err: err as Error });
  }
  try {
    const cached = await AsyncStorage.getItem(CACHE_KEY);
    if (cached) return { contacts: JSON.parse(cached) as EmergencyContact[], source: 'cached' };
  } catch {
    // fall through
  }
  return { contacts: OFFLINE_EMERGENCY_CONTACTS, source: 'default' };
}

export async function callNumber(phone: string, label?: string) {
  const url = `tel:${phone.replace(/[^\d+]/g, '')}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(label ?? 'Call', `Unable to start a call on this device. Please dial ${phone} directly.`);
  }
}

/** A personal trusted contact, stored only on this device (never uploaded). */
export interface TrustedContact {
  name: string;
  phone: string;
}

export async function getTrustedContact(): Promise<TrustedContact | null> {
  const raw = await secureStorage.getItem(TRUSTED_KEY);
  return raw ? (JSON.parse(raw) as TrustedContact) : null;
}

export async function setTrustedContact(c: TrustedContact | null) {
  if (!c) return secureStorage.removeItem(TRUSTED_KEY);
  return secureStorage.setItem(TRUSTED_KEY, JSON.stringify(c));
}
