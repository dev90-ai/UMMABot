import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { config } from '@/config';
import { logger } from '@/lib/logger';
import { secureStorage } from '@/lib/secureStorage';

if (!config.supabaseUrl || !config.supabaseAnonKey) {
  throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set when EXPO_PUBLIC_API_MODE=supabase.');
}

/**
 * Supabase client. Only the public anon key is bundled; all access is
 * governed by Row Level Security. Sessions are stored in the device
 * keychain/keystore (chunked SecureStore), never in plain AsyncStorage.
 */
export const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
  auth: {
    storage: secureStorage,
    storageKey: 'ummabot.auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'implicit',
  },
  global: { headers: { 'x-client-info': `ummabot-app/${config.appVersion}` } },
});

// Refresh tokens only while the app is in the foreground (Supabase RN guidance).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

// Monitoring: forward client warnings/errors (already redacted) to the client-log function.
logger.setRemoteSink(async (records) => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await supabase.functions.invoke('client-log', {
    body: {
      platform: Platform.OS,
      appVersion: config.appVersion,
      records: records.map((r) => ({ level: r.level, event: r.event.slice(0, 80), data: r.data })),
    },
  });
});
