/**
 * POST /functions/v1/send-push  { notification_id }   (called by the database)
 *
 * Delivers an in-app notification as a phone push notification via the Expo
 * Push service. Called by the `notifications_push` trigger (pg_net) with a
 * shared secret header — not by the app. Push text is deliberately discreet
 * because lock screens may be visible to others.
 */
import { handler, HttpError, json, readJson } from '../_shared/http.ts';
import { log } from '../_shared/log.ts';
import { admin } from '../_shared/supabase.ts';

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(
  handler(async (req) => {
    const secret = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';
    if (!secret || !timingSafeEqual(req.headers.get('x-webhook-secret') ?? '', secret)) throw new HttpError(401, 'auth', 'Unauthorized.');
    const body = (await readJson(req, 2_000)) as { notification_id?: string };
    if (!body.notification_id) throw new HttpError(400, 'validation', 'Missing notification id.');

    const { data: n } = await admin.from('notifications').select('id, user_id, kind, title').eq('id', body.notification_id).maybeSingle();
    if (!n) return json(req, { sent: 0 });
    const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', n.user_id);
    if (!tokens?.length) return json(req, { sent: 0 });

    const messages = tokens.map((t) => ({
      to: t.token,
      title: 'UMMABot',
      body: n.title, // short, non-sensitive headline only (e.g. "Booking confirmed")
      sound: 'default',
      channelId: 'reminders',
      data: { kind: n.kind, notificationId: n.id },
    }));
    const res = await fetch(EXPO_PUSH, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(messages) });
    const result = await res.json().catch(() => ({}));

    // Remove tokens for uninstalled apps.
    const tickets: { status: string; details?: { error?: string } }[] = result?.data ?? [];
    const dead = tickets.map((t, i) => (t?.details?.error === 'DeviceNotRegistered' ? tokens[i].token : null)).filter(Boolean) as string[];
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

    log('info', 'push.sent', { kind: n.kind, devices: tokens.length, removed: dead.length, ok: res.ok });
    return json(req, { sent: tokens.length - dead.length });
  }),
);
