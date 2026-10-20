/**
 * Runtime configuration. Only EXPO_PUBLIC_* values are bundled into the app,
 * so nothing secret may ever be placed here (the Gemini key lives only in
 * Supabase Edge Function secrets).
 */
const apiMode = process.env.EXPO_PUBLIC_API_MODE === 'supabase' ? 'supabase' : 'mock';

export const config = {
  apiMode: apiMode as 'mock' | 'supabase',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  /** Students: <number>@students.umma.ac.ke · Staff: name@umma.ac.ke (rules in lib/validation.ts). */
  allowedEmailDomains: ['students.umma.ac.ke', 'umma.ac.ke'],
  /** Lock the app after this many minutes in the background. */
  sessionIdleTimeoutMin: 30,
  /** Show demo-account shortcuts and "Demo data" labels. */
  isDemoMode: apiMode === 'mock',
  appVersion: '1.0.0',
} as const;
