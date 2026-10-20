/**
 * POST /functions/v1/chat
 *
 * React Native app → (this function) → safety processing → Gemini → reply.
 *
 *  1. Authenticate the caller (JWT) and require an active student account.
 *  2. Validate and sanitise input (zod). Voice messages are transcribed first
 *     (audio is processed in memory and never stored).
 *  3. Rate-limit per student (burst + hourly limit from admin settings).
 *  4. Respect the admin AI kill-switch.
 *  5. Rule-based safety classification (English, Somali, Swahili) BEFORE any
 *     model reply. Level 3 → fixed crisis reply in the student's language.
 *  6. Otherwise call Gemini with a constrained system prompt and structured
 *     output (reply, model risk, language, suggested in-app resources);
 *     final risk = max(rule, model).
 *  7. Persist messages (unless the student turned chat history off) and log an
 *     anonymous safety event for levels 2–3. Logs contain metadata only.
 */
import { z } from 'npm:zod@4';

import { FALLBACK_REPLY, generateReply, RETRY_REPLY, transcribeAudio, type CatalogItem, type ChatTurn, type Language } from '../_shared/gemini.ts';
import { handler, HttpError, json, readJson } from '../_shared/http.ts';
import { log } from '../_shared/log.ts';
import { classifyRisk, detectLanguage, maxRisk, type RiskLevel } from '../_shared/safety.ts';
import { admin, rateLimit, requireCaller } from '../_shared/supabase.ts';

// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

const MAX_AUDIO_BASE64 = 1_400_000; // ≈ 1 MB of audio, about 60 s at the app's recording settings

const Body = z
  .object({
    sessionId: z.string().max(80).nullable().optional(),
    content: z.string().transform(clean).pipe(z.string().max(2000)).optional().default(''),
    topic: z.string().max(60).nullable().optional(),
    audio: z
      .object({
        base64: z.string().min(100).max(MAX_AUDIO_BASE64).regex(/^[A-Za-z0-9+/=]+$/),
        mimeType: z.enum(['audio/mp4', 'audio/m4a', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/webm', 'audio/ogg']),
      })
      .optional(),
    // Only used when chat history is OFF: the client supplies recent turns.
    history: z
      .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000).transform(clean) }))
      .max(12)
      .optional(),
  })
  .refine((b) => b.content.length > 0 || !!b.audio, { message: 'Empty message' });

const TITLES: [RegExp, string][] = [
  [/\b(exams?|study|studying|assignments?|deadlines?|lectures?|grades?|coursework|semesters?|cats?|revision|imtixaan\w*|waxbarasho)\b/i, 'Academic stress'],
  [/\b(sleep|insomnia|tired|awake|night|hurdo|seexan)\b/i, 'Sleep difficulties'],
  [/\b(anxious|anxiety|worr\w*|nervous|panic|walwal|cabsi)\b/i, 'Anxiety and worry'],
  [/\b(lonely|alone|isolated|kalinimo|keli)\b/i, 'Feeling lonely'],
  [/\b(relationship|partner|friend|roommate|family|parents?|qoys|saaxiib)\b/i, 'Relationships'],
  [/\b(motivat\w*|procrastinat\w*|focus)\b/i, 'Motivation'],
];
const titleFor = (text: string) => TITLES.find(([re]) => re.test(text))?.[1] ?? 'How I feel';

let catalogCache: { at: number; items: CatalogItem[] } | null = null;
async function resourceCatalog(): Promise<CatalogItem[]> {
  if (catalogCache && Date.now() - catalogCache.at < 10 * 60_000) return catalogCache.items;
  const { data } = await admin.from('resources').select('id, title').eq('status', 'published').order('title').limit(60);
  catalogCache = { at: Date.now(), items: (data ?? []) as CatalogItem[] };
  return catalogCache.items;
}

Deno.serve(
  handler(
    async (req) => {
      const started = Date.now();
      const caller = await requireCaller(req, ['student']);
      const parsed = Body.safeParse(await readJson(req, MAX_AUDIO_BASE64 + 80_000));
      if (!parsed.success) throw new HttpError(400, 'validation', 'Please check your message and try again.');
      const input = parsed.data;

      const { data: settings } = await admin
        .from('admin_settings')
        .select('ai_enabled, ai_model, max_messages_per_hour, crisis_message_en, crisis_message_so')
        .single();
      if (!settings?.ai_enabled) {
        throw new HttpError(503, 'unavailable', 'UMMABot chat is switched off at the moment. You can still use resources, exercises and counselling booking.');
      }
      await rateLimit(`chat:burst:${caller.id}`, 10, 60);
      await rateLimit(`chat:hour:${caller.id}`, settings.max_messages_per_hour ?? 60, 3600);

      const prefs = caller.preferences ?? {};
      const aiPrefs = prefs.ai ?? {};
      const saveHistory = prefs?.privacy?.saveChatHistory !== false;

      // ---- Voice → text (never stored) ------------------------------------
      let content = input.content;
      let fromVoice = false;
      let spokenLanguage: Language | null = null;
      if (input.audio) {
        await rateLimit(`chat:voice:${caller.id}`, 30, 3600);
        const t = await transcribeAudio({ model: settings.ai_model, base64: input.audio.base64, mimeType: input.audio.mimeType });
        if (!t.transcript) throw new HttpError(422, 'validation', "Sorry, I couldn't hear anything in that recording. Please try again.");
        content = clean(t.transcript).slice(0, 2000);
        fromVoice = true;
        spokenLanguage = t.language;
      }
      const now = new Date().toISOString();

      // ---- Session & history -------------------------------------------------
      let session: Record<string, unknown> | null = null;
      let history: ChatTurn[] = [];
      if (saveHistory && input.sessionId && !input.sessionId.startsWith('ephemeral-')) {
        const { data } = await admin.from('chat_sessions').select('*').eq('id', input.sessionId).eq('user_id', caller.id).maybeSingle();
        if (!data) throw new HttpError(404, 'not_found', 'That conversation could not be found.');
        session = data;
        const { data: msgs } = await admin.from('chat_messages').select('role, content').eq('session_id', input.sessionId).order('created_at', { ascending: false }).limit(12);
        history = (msgs ?? []).reverse() as ChatTurn[];
      } else if (!saveHistory) {
        history = input.history ?? [];
      }

      // ---- Language & safety (rules first) -------------------------------
      const userLanguage: Language = aiPrefs.language === 'so' ? 'so' : aiPrefs.language === 'en' ? 'en' : (spokenLanguage ?? detectLanguage(content));
      const rule = classifyRisk(content);
      let risk: RiskLevel = rule.level;
      let reply: string;
      let replyLanguage: Language = userLanguage;
      let resourceIds: string[] = [];
      let modelUsed = 'none';
      const crisisText = (lang: Language) => (lang === 'so' ? settings.crisis_message_so : settings.crisis_message_en);

      if (rule.level === 3) {
        reply = crisisText(userLanguage);
      } else {
        const firstName = caller.fullName.replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, '').split(' ')[0] || null;
        const ai = await generateReply({ model: settings.ai_model, prefs: aiPrefs, firstName, history, message: content, catalog: await resourceCatalog() });
        modelUsed = ai.modelUsed;
        replyLanguage = ai.blocked ? userLanguage : ai.language;
        risk = maxRisk(rule.level, ai.risk);
        if (risk === 3) reply = crisisText(replyLanguage);
        else if (ai.blockReason === 'safety') reply = FALLBACK_REPLY[replyLanguage];
        else if (ai.blockReason === 'invalid') reply = RETRY_REPLY[replyLanguage];
        else {
          reply = ai.reply;
          resourceIds = ai.resourceIds;
        }
        // Only a safety block is a risk signal; a technical failure must not trigger the counsellor prompt.
        if (ai.blockReason === 'safety') risk = maxRisk(risk, 2);
      }

      if (risk >= 2) {
        // Anonymous aggregate only: no user id, no content.
        await admin.from('safety_events').insert({ level: risk, source: fromVoice ? 'voice' : 'chat' });
      }

      // ---- Persist ------------------------------------------------------------
      const userRow = { role: 'user', content, risk_level: rule.level, language: userLanguage, from_voice: fromVoice, resource_ids: [] as string[] };
      const botRow = { role: 'assistant', content: reply, risk_level: risk, language: replyLanguage, from_voice: false, resource_ids: resourceIds };
      let userMessage: Record<string, unknown>;
      let assistantMessage: Record<string, unknown>;
      if (saveHistory) {
        if (!session) {
          const { data, error } = await admin.from('chat_sessions').insert({ user_id: caller.id, title: titleFor(content), topic: input.topic ?? null }).select('*').single();
          if (error) throw error;
          session = data;
        }
        const sid = session!.id as string;
        const { data: rows, error } = await admin
          .from('chat_messages')
          .insert([
            { session_id: sid, user_id: caller.id, ...userRow, created_at: now },
            { session_id: sid, user_id: caller.id, ...botRow, created_at: new Date().toISOString() },
          ])
          .select('*');
        if (error) throw error;
        [userMessage, assistantMessage] = (rows ?? []).sort((a, b) => (a.role === 'user' ? -1 : b.role === 'user' ? 1 : 0));
        const { data: updated } = await admin
          .from('chat_sessions')
          .update({ last_message_preview: reply.slice(0, 110), highest_risk_level: Math.max(Number(session!.highest_risk_level ?? 1), risk), updated_at: new Date().toISOString() })
          .eq('id', sid)
          .select('*')
          .single();
        session = updated ?? session;
      } else {
        const sid = input.sessionId?.startsWith('ephemeral-') ? input.sessionId : `ephemeral-${crypto.randomUUID()}`;
        session = { id: sid, user_id: caller.id, title: titleFor(content), topic: input.topic ?? null, last_message_preview: reply.slice(0, 110), highest_risk_level: risk, created_at: now, updated_at: now };
        userMessage = { id: crypto.randomUUID(), session_id: sid, ...userRow, reported: false, created_at: now };
        assistantMessage = { id: crypto.randomUUID(), session_id: sid, ...botRow, reported: false, created_at: new Date().toISOString() };
      }

      log('info', 'chat.reply', { risk, rule: rule.level, model: modelUsed, ms: Date.now() - started, persisted: saveHistory, voice: fromVoice, lang: replyLanguage });
      return json(req, { userMessage, assistantMessage, riskLevel: risk, session });
    },
    { maxBodyBytes: MAX_AUDIO_BASE64 + 80_000 },
  ),
);
