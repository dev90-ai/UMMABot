import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { HttpError } from './http.ts';

const URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/**
 * Service-role client. Bypasses RLS, so it is used only after the caller has
 * been authenticated and authorised in code. Queries go through PostgREST,
 * which uses Supabase's managed connection pool (Supavisor), so functions
 * never open raw Postgres connections.
 */
export const admin: SupabaseClient = createClient(URL, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** A client that acts as the calling user (RLS applies). */
export function userClient(req: Request): SupabaseClient {
  return createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
}

export interface Caller {
  id: string;
  email: string;
  role: 'student' | 'counsellor' | 'admin';
  fullName: string;
  preferences: Record<string, any>;
}

/** Verifies the JWT with Supabase Auth and loads the active profile. */
export async function requireCaller(req: Request, roles?: Caller['role'][]): Promise<Caller> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) throw new HttpError(401, 'auth', 'Please sign in again.');
  const { data, error } = await admin.auth.getUser(auth.slice(7));
  if (error || !data.user) throw new HttpError(401, 'auth', 'Your session has ended. Please sign in again.');

  const { data: profile } = await admin
    .from('profiles')
    .select('id, email, role, full_name, status, preferences')
    .eq('id', data.user.id)
    .single();
  if (!profile || profile.status !== 'active') throw new HttpError(403, 'forbidden', 'This account is not active.');
  if (roles && !roles.includes(profile.role)) throw new HttpError(403, 'forbidden', 'You do not have permission to do that.');
  return { id: profile.id, email: profile.email, role: profile.role, fullName: profile.full_name, preferences: profile.preferences ?? {} };
}

/** Postgres-backed rate limit shared across all function instances. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const { data, error } = await admin.rpc('check_rate_limit', { p_key: key, p_limit: limit, p_window_seconds: windowSec });
  if (error) {
    console.error(JSON.stringify({ level: 'error', event: 'rate_limit_failed', message: error.message }));
    return; // fail open on infrastructure error; other limits still apply
  }
  if (data === false) {
    throw new HttpError(429, 'rate_limited', 'You are sending messages very quickly. Please wait a moment and try again.', { retryAfterSec: Math.min(windowSec, 60) });
  }
}
