import { config } from '@/config';
import { mockApi } from './mock/mockApi';
import type { UmmaApi } from './types';

/**
 * The active backend. Set EXPO_PUBLIC_API_MODE=supabase (plus the Supabase
 * URL and anon key) to use the real backend; otherwise the in-device mock
 * API with demo data is used.
 */
function select(): UmmaApi {
  if (config.apiMode === 'supabase') {
    // Required lazily so the Supabase client is only initialised when used.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./supabase/supabaseApi').supabaseApi as UmmaApi;
  }
  return mockApi;
}

export const api: UmmaApi = select();
export type { UmmaApi } from './types';
