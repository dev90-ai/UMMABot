/**
 * GET /functions/v1/health — uptime-monitor endpoint (no auth, no data).
 * Returns 200 when the database is reachable and the AI key is configured.
 */
import { handler, json } from '../_shared/http.ts';
import { admin } from '../_shared/supabase.ts';

Deno.serve(
  handler(async (req) => {
    const started = Date.now();
    const { error } = await admin.from('admin_settings').select('id').limit(1);
    const ok = !error;
    return json(req, { ok, database: ok ? 'up' : 'down', ai: Deno.env.get('GEMINI_API_KEY') ? 'configured' : 'missing', latencyMs: Date.now() - started }, ok ? 200 : 503);
  }),
);
