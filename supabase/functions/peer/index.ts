/**
 * POST /functions/v1/peer  { action: 'post', topic, body } | { action: 'comment', postId, body }
 *
 * Anonymous peer support with automated screening:
 *   1. Rule-based risk check (English / Somali / Swahili crisis language).
 *   2. Personal-information check (phone numbers, emails, student numbers, handles).
 *   3. Gemini moderation for community-rule breaches (fails closed → review).
 * Safe content is published immediately; anything concerning or high-risk is
 * held for counsellor/admin review. High-risk authors receive a private
 * notification with crisis support — their identity is never revealed.
 */
import { z } from 'npm:zod@4';

import { moderateText } from '../_shared/gemini.ts';
import { handler, HttpError, json, readJson } from '../_shared/http.ts';
import { log } from '../_shared/log.ts';
import { classifyRisk } from '../_shared/safety.ts';
import { admin, rateLimit, requireCaller } from '../_shared/supabase.ts';

// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n').trim();

const Body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('post'),
    topic: z.enum(['academic', 'anxiety', 'relationships', 'loneliness', 'sleep', 'general']),
    body: z.string().transform(clean).pipe(z.string().min(10).max(1500)),
  }),
  z.object({
    action: z.literal('comment'),
    postId: z.string().uuid(),
    body: z.string().transform(clean).pipe(z.string().min(2).max(800)),
  }),
]);

const PII: [RegExp, string][] = [
  [/(\+?254|0)\s?7\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|\b\d{3}[\s-]?\d{3}[\s-]?\d{4}\b/, 'personal_info'], // phone numbers
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, 'personal_info'], // emails
  [/\b[A-Z]{2,6}\/(19|20)\d{2}\/\d{3,8}\b/i, 'personal_info'], // registration numbers
  [/(^|\s)@[a-z0-9_.]{3,}/i, 'personal_info'], // social handles
  [/\b(https?:\/\/|www\.)\S+/i, 'link'],
];

const ADJECTIVES = ['Calm', 'Gentle', 'Quiet', 'Brave', 'Kind', 'Steady', 'Hopeful', 'Bright', 'Patient', 'Warm', 'Wise', 'Clear'];
const NOUNS = ['Heron', 'Acacia', 'Falcon', 'River', 'Cedar', 'Gazelle', 'Lantern', 'Meadow', 'Harbour', 'Sparrow', 'Baobab', 'Horizon'];
const alias = () => `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${NOUNS[Math.floor(Math.random() * NOUNS.length)]}`;

async function notifyModerators(title: string, body: string) {
  const { data } = await admin.from('profiles').select('id').in('role', ['counsellor', 'admin']).eq('status', 'active');
  if (data?.length) await admin.from('notifications').insert(data.map((p) => ({ user_id: p.id, kind: 'system', title, body })));
}

Deno.serve(
  handler(async (req) => {
    const caller = await requireCaller(req, ['student']);
    const parsed = Body.safeParse(await readJson(req, 16_000));
    if (!parsed.success) throw new HttpError(400, 'validation', 'Posts must be between 10 and 1,500 characters (comments 2–800).');
    const input = parsed.data;
    await rateLimit(`peer:${input.action}:${caller.id}`, input.action === 'post' ? 5 : 20, 3600);

    // ---- Automated screening -------------------------------------------
    const risk = classifyRisk(input.body);
    const flags = new Set<string>(risk.categories);
    for (const [re, flag] of PII) if (re.test(input.body)) flags.add(flag);
    if (risk.level === 3) flags.add('crisis');
    else if (risk.level === 2) flags.add('concerning');

    if (risk.level < 3) {
      const { data: s } = await admin.from('admin_settings').select('ai_model').single();
      const m = await moderateText(s?.ai_model ?? 'gemini-3.5-flash', input.body);
      if (!m.allowed) m.categories.forEach((c) => flags.add(c));
      if (!m.allowed && m.categories.length === 0) flags.add('needs_review');
    }
    // Concerning/high-risk content, personal information, links or any moderation flag → human review.
    const needsReview = risk.level >= 2 || flags.size > 0;
    const status = needsReview ? 'pending_review' : 'published';

    // ---- Store ------------------------------------------------------------
    let item: Record<string, unknown>;
    if (input.action === 'post') {
      const { data, error } = await admin
        .from('peer_posts')
        .insert({ author_id: caller.id, alias: alias(), topic: input.topic, body: input.body, status, risk_level: risk.level, flags: [...flags] })
        .select('id, alias, topic, body, status, comment_count, created_at')
        .single();
      if (error) throw error;
      item = { ...data, is_mine: true };
    } else {
      const { data: post } = await admin.from('peer_posts').select('id, author_id, status').eq('id', input.postId).maybeSingle();
      if (!post || post.status !== 'published') throw new HttpError(404, 'not_found', 'This post is not available.');
      const { data, error } = await admin
        .from('peer_comments')
        .insert({ post_id: input.postId, author_id: caller.id, alias: post.author_id === caller.id ? 'Original poster' : alias(), body: input.body, status, risk_level: risk.level, flags: [...flags] })
        .select('id, post_id, alias, body, status, created_at')
        .single();
      if (error) throw error;
      item = { ...data, is_mine: true };
    }

    // ---- Escalation --------------------------------------------------------
    if (risk.level === 3) {
      await admin.from('safety_events').insert({ level: 3, source: 'peer' });
      await admin.from('notifications').insert({
        user_id: caller.id,
        kind: 'system',
        title: 'Support is available right now',
        body: 'Your post is being reviewed. If you are in danger or thinking of harming yourself, please use Emergency Support or contact the counselling office now.',
      });
      await notifyModerators('Urgent: post needs review', 'A high-risk anonymous post is waiting in the moderation queue.');
    } else if (status === 'pending_review') {
      await notifyModerators('Post awaiting review', 'An anonymous peer-support post was flagged for review.');
    }

    log('info', 'peer.submit', { action: input.action, status, risk: risk.level, flags: [...flags].length });
    return json(req, {
      item,
      status,
      showCrisisSupport: risk.level >= 2,
      message:
        status === 'published'
          ? 'Shared anonymously.'
          : risk.level === 3
            ? 'Thank you for sharing. A counsellor will review this before it appears. If you are in danger, please use Emergency Support now.'
            : 'Thank you for sharing. Your post will appear once a moderator has reviewed it.',
    });
  }, { maxBodyBytes: 16_000 }),
);
