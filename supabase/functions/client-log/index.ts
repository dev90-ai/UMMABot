/**
 * POST /functions/v1/client-log  { records: [{ level, event, data, at }], platform, appVersion }
 *
 * Monitoring sink for app warnings/errors. The app redacts sensitive keys
 * before sending; this function re-validates, caps sizes and rate-limits.
 */
import { z } from 'npm:zod@4';

import { handler, json, readJson } from '../_shared/http.ts';
import { admin, rateLimit, requireCaller } from '../_shared/supabase.ts';

const SENSITIVE = /pass|token|secret|content|message|note|body|journal|details|email|phone|name/i;

const Body = z.object({
  platform: z.string().max(20).optional(),
  appVersion: z.string().max(20).optional(),
  records: z
    .array(
      z.object({
        level: z.enum(['warn', 'error']),
        event: z.string().max(80).regex(/^[a-z0-9_.:-]+$/i),
        data: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .max(20),
});

Deno.serve(
  handler(async (req) => {
    const caller = await requireCaller(req);
    await rateLimit(`client_log:${caller.id}`, 60, 3600);
    const parsed = Body.safeParse(await readJson(req, 16_000));
    if (!parsed.success) return json(req, { ok: false }, 400);

    const rows = parsed.data.records.map((r) => {
      const data: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r.data ?? {}).slice(0, 12)) {
        data[k] = SENSITIVE.test(k) ? '[redacted]' : typeof v === 'string' ? v.slice(0, 200) : v;
      }
      return { user_id: caller.id, level: r.level, event: r.event, data, platform: parsed.data.platform ?? null, app_version: parsed.data.appVersion ?? null };
    });
    if (rows.length) await admin.from('client_logs').insert(rows);
    return json(req, { ok: true });
  }, { maxBodyBytes: 16_000 }),
);
