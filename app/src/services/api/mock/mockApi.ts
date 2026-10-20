import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { getCheckin, scoreCheckin } from '@/data/checkins';
import { mergePreferences } from '@/data/defaults';
import { MOOD_LABEL, REASON_LABEL } from '@/data/labels';
import { clone } from '@/lib/clone';
import { addDays, DAY, startOfDay, weekdayShort } from '@/lib/dates';
import { AppError } from '@/lib/errors';
import { uuid } from '@/lib/ids';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
import { secureStorage } from '@/lib/secureStorage';
import { sleep } from '@/lib/sleep';
import {
  adminSettingsSchema,
  availabilitySchema,
  chatMessageSchema,
  counsellingRequestSchema,
  emergencyContactSchema,
  forgotPasswordSchema,
  journalSchema,
  loginSchema,
  moodEntrySchema,
  passwordSchema,
  profileUpdateSchema,
  registerSchema,
  renameSessionSchema,
  resourceSchema,
  scheduleAppointmentSchema,
  blockSchema,
  examSchema,
  goalSchema,
  peerCommentSchema,
  peerPostSchema,
  supportServiceSchema,
  validate,
} from '@/lib/validation';
import { classifyRisk, detectLanguage, maxRisk } from '@/safety/riskClassifier';
import { toLocalDateString } from '@/lib/dates';
import type {
  AdminStats,
  ChatSession,
  CounsellingRequest,
  Profile,
  Role,
  StudentCase,
} from '@/types/domain';
import type { UmmaApi } from '../types';
import { generateMockReply, mockSomaliReply, suggestResources, suggestTitle } from './mockAi';
import { buildSeed, DEMO_PASSWORD, MOCK_DB_VERSION, type MockDb, type MockUser } from './seed';

/**
 * In-device mock backend used while the Supabase backend is not configured.
 * It enforces the same authorisation rules as the database RLS policies so
 * the UI behaves identically in both modes. Data is stored locally and is
 * DEMO DATA ONLY — never use mock mode with real students.
 */

const DB_KEY = 'ummabot.mockdb';
const SESSION_KEY = 'ummabot.mock.session';
const SESSION_TTL_MS = 7 * DAY;
const MIN_GROUP = 5;

let db: MockDb | null = null;
let currentUserId: string | null = null;
const ephemeralSessions = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const hashPassword = (pw: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `ummabot-mock::${pw}`);
const latency = (base = 250) => sleep(base + Math.random() * 250);
const nowIso = () => new Date().toISOString();

async function getDb(): Promise<MockDb> {
  if (db) return db;
  try {
    const raw = await AsyncStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb;
      if (parsed.version === MOCK_DB_VERSION) {
        db = parsed;
        return db;
      }
    }
  } catch (err) {
    logger.warn('mock.db_load_failed', { err: err as Error });
  }
  db = buildSeed(await hashPassword(DEMO_PASSWORD));
  persist();
  return db;
}

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!db) return;
    const snapshot: MockDb = {
      ...db,
      chatSessions: db.chatSessions.filter((s) => !ephemeralSessions.has(s.id)),
      chatMessages: db.chatMessages.filter((m) => !ephemeralSessions.has(m.sessionId)),
    };
    AsyncStorage.setItem(DB_KEY, JSON.stringify(snapshot)).catch((err) => logger.warn('mock.db_save_failed', { err }));
  }, 200);
}

const toProfile = (u: MockUser): Profile => {
  const { passwordHash: _omit, ...p } = u;
  return clone(p);
};

async function me(roles?: Role[]): Promise<MockUser> {
  const d = await getDb();
  const user = d.users.find((u) => u.id === currentUserId);
  if (!user) throw new AppError('auth', 'Your session has ended. Please sign in again.');
  if (user.status !== 'active') throw new AppError('forbidden', 'This account has been deactivated. Contact the university support office.');
  if (roles && !roles.includes(user.role)) throw new AppError('forbidden', 'You do not have permission to do that.');
  user.lastActiveAt = nowIso();
  return user;
}

function audit(actor: MockUser, action: string, target: string) {
  db!.audit.unshift({ id: uuid(), actorId: actor.id, actorName: actor.fullName, action, target, createdAt: nowIso() });
  db!.audit = db!.audit.slice(0, 300);
}

function notify(userId: string, kind: 'appointment' | 'counselling' | 'checkin' | 'recommendation' | 'system', title: string, body: string) {
  db!.notifications.unshift({ id: uuid(), userId, kind, title, body, read: false, createdAt: nowIso() });
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function bookingReference() {
  let r = 'UMB-';
  for (let i = 0; i < 6; i++) r += REF_CHARS[Math.floor(Math.random() * REF_CHARS.length)];
  return r;
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

/** Free slots = counsellor weekly availability − booked sessions − blocks − the next hour. */
function computeSlots(d: MockDb, counsellorId: string | null, fromDate: string, days: number, ignoreAppointmentId?: string) {
  const slotMin = d.settings.bookingSlotMinutes ?? 60;
  const earliest = Date.now() + 60 * 60_000;
  const out: { counsellorId: string; counsellorName: string; startsAt: string; endsAt: string }[] = [];
  const counsellors = d.users.filter((u) => u.role === 'counsellor' && u.status === 'active' && (!counsellorId || u.id === counsellorId));
  for (const c of counsellors) {
    const avail = d.availability[c.id] ?? [];
    for (let i = 0; i < Math.min(Math.max(days, 1), 31); i++) {
      const day = new Date(fromDate + 'T00:00:00');
      day.setDate(day.getDate() + i);
      const weekday = ((day.getDay() + 6) % 7) + 1;
      for (const a of avail.filter((x) => x.weekday === weekday)) {
        const [sh, sm] = a.start.split(':').map(Number);
        const [eh, em] = a.end.split(':').map(Number);
        const end = new Date(day);
        end.setHours(eh, em, 0, 0);
        for (let t = new Date(day.setHours(sh, sm, 0, 0)); t.getTime() + slotMin * 60_000 <= end.getTime(); t = new Date(t.getTime() + slotMin * 60_000)) {
          const st = t.getTime();
          const en = st + slotMin * 60_000;
          if (st < earliest) continue;
          const booked = d.appointments.some((ap) => ap.counsellorId === c.id && ap.status === 'scheduled' && ap.id !== ignoreAppointmentId && overlaps(st, en, +new Date(ap.startsAt), +new Date(ap.startsAt) + ap.durationMin * 60_000));
          const blocked = d.blocks.some((b) => b.counsellorId === c.id && overlaps(st, en, +new Date(b.startsAt), +new Date(b.endsAt)));
          if (!booked && !blocked) out.push({ counsellorId: c.id, counsellorName: c.fullName, startsAt: new Date(st).toISOString(), endsAt: new Date(en).toISOString() });
        }
      }
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.counsellorName.localeCompare(b.counsellorName));
}

function notifyWaitlist(d: MockDb, counsellorId: string, freedAt: string) {
  const day = toLocalDateString(new Date(freedAt));
  d.waitlist
    .filter((w) => w.status === 'waiting' && (!w.counsellorId || w.counsellorId === counsellorId) && (!w.preferredDate || w.preferredDate === day))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 3)
    .forEach((w) => {
      w.status = 'notified';
      w.notifiedAt = nowIso();
      notify(w.studentId, 'counselling', 'A counselling slot is available', 'A slot has opened up. Open UMMABot to book it before someone else does.');
    });
}

const ALIAS_A = ['Calm', 'Gentle', 'Quiet', 'Brave', 'Kind', 'Steady', 'Hopeful', 'Bright', 'Patient', 'Warm'];
const ALIAS_B = ['Heron', 'Acacia', 'Falcon', 'River', 'Cedar', 'Gazelle', 'Lantern', 'Meadow', 'Sparrow', 'Baobab'];
const randomAlias = () => `${ALIAS_A[Math.floor(Math.random() * ALIAS_A.length)]} ${ALIAS_B[Math.floor(Math.random() * ALIAS_B.length)]}`;
const PII = [/(\+?254|0)\s?7\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, /\b[A-Z]{2,6}\/(19|20)\d{2}\/\d{3,8}\b/i, /(^|\s)@[a-z0-9_.]{3,}/i, /\b(https?:\/\/|www\.)\S+/i];

/** Offline stand-in for the server's peer screening (rules only; the server also uses Gemini moderation). */
function screenPeerText(text: string) {
  const risk = classifyRisk(text);
  const flags = new Set(risk.categories);
  if (PII.some((re) => re.test(text))) flags.add('personal_info');
  const status = risk.level >= 2 || flags.size > 0 ? ('pending_review' as const) : ('published' as const);
  return { risk: risk.level, flags: [...flags], status };
}

function peerResult(status: 'published' | 'pending_review', risk: number) {
  return {
    status,
    showCrisisSupport: risk >= 2,
    message:
      status === 'published'
        ? 'Shared anonymously.'
        : risk === 3
          ? 'Thank you for sharing. A counsellor will review this before it appears. If you are in danger, please use Emergency Support now.'
          : 'Thank you for sharing. Your post will appear once a moderator has reviewed it.',
  };
}

function notFound(what = 'item'): never {
  throw new AppError('not_found', `That ${what} could not be found.`);
}

/** Pending requests in the shared queue reveal only minimal identity to counsellors. */
function queueView(r: CounsellingRequest): CounsellingRequest {
  const [first, last] = r.studentName.split(' ');
  return { ...r, studentName: `${first} ${last ? last[0] + '.' : ''}`.trim(), studentEmail: '' };
}

function purgeExpiredChats(d: MockDb, user: MockUser) {
  const days = user.preferences.conversation.autoDeleteDays;
  if (!days) return;
  const cutoff = Date.now() - days * DAY;
  const expired = new Set(d.chatSessions.filter((s) => s.userId === user.id && new Date(s.updatedAt).getTime() < cutoff).map((s) => s.id));
  if (!expired.size) return;
  d.chatSessions = d.chatSessions.filter((s) => !expired.has(s.id));
  d.chatMessages = d.chatMessages.filter((m) => !expired.has(m.sessionId));
  persist();
}

function ownSession(d: MockDb, user: MockUser, sessionId: string): ChatSession {
  const s = d.chatSessions.find((x) => x.id === sessionId);
  if (!s || s.userId !== user.id) notFound('conversation');
  return s;
}

function studentCase(d: MockDb, studentId: string, counsellorId: string): StudentCase {
  const s = d.users.find((u) => u.id === studentId && u.role === 'student');
  if (!s) notFound('student');
  const reqs = d.requests.filter((r) => r.studentId === studentId && r.counsellorId === counsellorId);
  if (!reqs.length) throw new AppError('forbidden', 'You are not assigned to this student.');
  const appts = d.appointments.filter((a) => a.studentId === studentId && a.counsellorId === counsellorId);
  const past = appts.filter((a) => a.status === 'completed').sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const next = appts.filter((a) => a.status === 'scheduled' && a.startsAt > nowIso()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return {
    studentId: s.id,
    studentName: s.fullName,
    studentEmail: s.email,
    studentNumber: s.studentId,
    programme: s.programme,
    openRequests: reqs.filter((r) => ['assigned', 'scheduled'].includes(r.status)).length,
    lastAppointmentAt: past[0]?.startsAt ?? null,
    nextAppointmentAt: next[0]?.startsAt ?? null,
    sharedCheckins: s.preferences.privacy.shareCheckinSummaryWithCounsellor
      ? clone(d.checkins.filter((c) => c.userId === s.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6))
      : [],
  };
}

export const mockApi: UmmaApi = {
  mode: 'mock',

  /* ======================= AUTH ======================= */
  auth: {
    async restore() {
      const d = await getDb();
      const raw = await secureStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      try {
        const { userId, expiresAt } = JSON.parse(raw) as { userId: string; expiresAt: number };
        const user = d.users.find((u) => u.id === userId);
        if (!user || expiresAt < Date.now() || user.status !== 'active') {
          await secureStorage.removeItem(SESSION_KEY);
          return null;
        }
        currentUserId = userId;
        return toProfile(user);
      } catch {
        await secureStorage.removeItem(SESSION_KEY);
        return null;
      }
    },

    async signIn(email, password) {
      const input = validate(loginSchema, { email, password });
      checkRateLimit('login', input.email);
      await latency(500);
      const d = await getDb();
      const user = d.users.find((u) => u.email === input.email);
      const hash = await hashPassword(input.password);
      // Same message for unknown email and wrong password (no account enumeration).
      if (!user || user.passwordHash !== hash) throw new AppError('auth', 'Incorrect email or password.');
      if (user.status !== 'active') throw new AppError('forbidden', 'This account has been deactivated. Contact the university support office.');
      currentUserId = user.id;
      user.lastActiveAt = nowIso();
      await secureStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS }));
      logger.info('auth.sign_in', { role: user.role });
      persist();
      return toProfile(user);
    },

    async signUp(raw) {
      const input = validate(registerSchema, raw);
      checkRateLimit('register');
      await latency(600);
      const d = await getDb();
      if (d.users.some((u) => u.email === input.email)) {
        throw new AppError('conflict', 'An account with this email already exists. Try signing in instead.', {
          fieldErrors: { email: 'An account with this email already exists.' },
        });
      }
      const base = d.users.find((u) => u.role === 'student')!;
      const user: MockUser = {
        id: uuid(),
        role: 'student',
        fullName: input.fullName,
        email: input.email,
        studentId: input.studentId ?? null,
        faculty: null,
        programme: null,
        yearOfStudy: null,
        phone: null,
        title: null,
        status: 'active',
        createdAt: nowIso(),
        lastActiveAt: nowIso(),
        consentAcceptedAt: nowIso(),
        onboardingCompleted: true,
        preferences: mergePreferences(clone(base.preferences), { privacy: { shareCheckinSummaryWithCounsellor: false } }),
        isDemo: false,
        passwordHash: await hashPassword(input.password),
      };
      d.users.push(user);
      currentUserId = user.id;
      await secureStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS }));
      persist();
      return { profile: toProfile(user), needsEmailConfirmation: false };
    },

    async sendPasswordReset(email) {
      const input = validate(forgotPasswordSchema, { email });
      checkRateLimit('passwordReset', input.email);
      await latency(500);
      // Always succeed (no account enumeration).
    },

    async completePasswordReset(_url, newPassword) {
      validate(passwordSchema, newPassword);
      await latency(400);
    },

    async changePassword(currentPassword, newPassword) {
      validate(passwordSchema, newPassword);
      const user = await me();
      if (user.passwordHash !== (await hashPassword(currentPassword))) {
        throw new AppError('auth', 'Your current password is incorrect.', { fieldErrors: { currentPassword: 'Incorrect password.' } });
      }
      user.passwordHash = await hashPassword(newPassword);
      audit(user, 'auth.password_change', 'Own account');
      persist();
    },

    async signOut() {
      currentUserId = null;
      await secureStorage.removeItem(SESSION_KEY);
    },

  },

  /* ======================= PROFILE ======================= */
  profile: {
    async get() {
      return toProfile(await me());
    },
    async update(raw) {
      const input = validate(profileUpdateSchema, raw);
      const user = await me();
      Object.assign(user, input);
      persist();
      return toProfile(user);
    },
    async updatePreferences(patch) {
      const user = await me();
      user.preferences = mergePreferences(user.preferences, patch);
      persist();
      return toProfile(user);
    },
    async completeOnboarding() {
      const user = await me();
      user.onboardingCompleted = true;
      persist();
      return toProfile(user);
    },
    async exportMyData() {
      const user = await me();
      const d = await getDb();
      const sessions = d.chatSessions.filter((s) => s.userId === user.id);
      const ids = new Set(sessions.map((s) => s.id));
      return JSON.stringify(
        {
          exportedAt: nowIso(),
          profile: toProfile(user),
          moodEntries: d.moods.filter((m) => m.userId === user.id),
          wellnessCheckins: d.checkins.filter((c) => c.userId === user.id),
          journalEntries: d.journal.filter((j) => j.userId === user.id),
          chatSessions: sessions,
          chatMessages: d.chatMessages.filter((m) => ids.has(m.sessionId)),
          counsellingRequests: d.requests.filter((r) => r.studentId === user.id),
          appointments: d.appointments.filter((a) => a.studentId === user.id),
        },
        null,
        2,
      );
    },
  },

  /* ======================= CHAT ======================= */
  chat: {
    async listSessions() {
      const user = await me(['student']);
      const d = await getDb();
      purgeExpiredChats(d, user);
      await latency(150);
      return clone(d.chatSessions.filter((s) => s.userId === user.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    },

    async getMessages(sessionId) {
      const user = await me(['student']);
      const d = await getDb();
      ownSession(d, user, sessionId);
      await latency(150);
      return clone(d.chatMessages.filter((m) => m.sessionId === sessionId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    },

    async send(raw) {
      const input = validate(chatMessageSchema, raw);
      const user = await me(['student']);
      checkRateLimit('chat', user.id);
      const d = await getDb();
      if (!d.settings.aiEnabled) {
        throw new AppError('unavailable', 'UMMABot chat is temporarily unavailable. You can still use resources, exercises and counselling booking.');
      }
      if (input.audio) {
        throw new AppError('unavailable', 'Voice messages need the live UMMABot server (they are transcribed securely online). Please type your message in demo mode.');
      }
      const prefLang = user.preferences.ai.language;
      const language = prefLang === 'so' ? 'so' : prefLang === 'en' ? 'en' : detectLanguage(input.content);

      let session: ChatSession;
      if (input.sessionId) {
        session = ownSession(d, user, input.sessionId);
      } else {
        session = {
          id: uuid(),
          userId: user.id,
          title: suggestTitle(input.content, input.topic),
          topic: input.topic ?? null,
          lastMessagePreview: null,
          highestRiskLevel: 1,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        d.chatSessions.push(session);
        if (!user.preferences.privacy.saveChatHistory) ephemeralSessions.add(session.id);
      }

      const { level } = classifyRisk(input.content);
      const userMessage = { id: uuid(), sessionId: session.id, role: 'user' as const, content: input.content, riskLevel: level, reported: false, resourceIds: [] as string[], language, fromVoice: false, createdAt: nowIso() };
      d.chatMessages.push(userMessage);

      await latency(level === 3 ? 400 : 900);

      const turn = d.chatMessages.filter((m) => m.sessionId === session.id).length;
      const content =
        level === 3
          ? language === 'so'
            ? d.settings.crisisMessageSo
            : d.settings.crisisMessageEn
          : language === 'so'
            ? mockSomaliReply(level as 1 | 2)
            : generateMockReply({ text: input.content, topic: session.topic, risk: level, prefs: user.preferences.ai, turn });
      const resourceIds = level === 3 ? [] : suggestResources(input.content, session.topic).filter((rid) => d.resources.some((r) => r.id === rid && r.status === 'published')).slice(0, 2);
      const assistantMessage = { id: uuid(), sessionId: session.id, role: 'assistant' as const, content, riskLevel: level, reported: false, resourceIds, language, fromVoice: false, createdAt: nowIso() };
      d.chatMessages.push(assistantMessage);

      session.highestRiskLevel = maxRisk(session.highestRiskLevel, level);
      session.lastMessagePreview = content.slice(0, 90);
      session.updatedAt = nowIso();
      if (level >= 2) d.safetyEvents.push({ level: level as 2 | 3, createdAt: nowIso() });
      logger.info('chat.reply', { risk: level });
      persist();
      return { userMessage: clone(userMessage), assistantMessage: clone(assistantMessage), riskLevel: level, session: clone(session) };
    },

    async renameSession(sessionId, title) {
      const input = validate(renameSessionSchema, { title });
      const user = await me(['student']);
      const s = ownSession(await getDb(), user, sessionId);
      s.title = input.title;
      persist();
      return clone(s);
    },

    async deleteSession(sessionId) {
      const user = await me(['student']);
      const d = await getDb();
      ownSession(d, user, sessionId);
      d.chatSessions = d.chatSessions.filter((s) => s.id !== sessionId);
      d.chatMessages = d.chatMessages.filter((m) => m.sessionId !== sessionId);
      persist();
    },

    async clearSession(sessionId) {
      const user = await me(['student']);
      const d = await getDb();
      const s = ownSession(d, user, sessionId);
      d.chatMessages = d.chatMessages.filter((m) => m.sessionId !== sessionId);
      s.lastMessagePreview = null;
      s.updatedAt = nowIso();
      persist();
    },

    async deleteAllSessions() {
      const user = await me(['student']);
      const d = await getDb();
      const ids = new Set(d.chatSessions.filter((s) => s.userId === user.id).map((s) => s.id));
      d.chatSessions = d.chatSessions.filter((s) => !ids.has(s.id));
      d.chatMessages = d.chatMessages.filter((m) => !ids.has(m.sessionId));
      persist();
    },

    async reportMessage(messageId, reason) {
      const user = await me(['student']);
      checkRateLimit('report', user.id);
      const d = await getDb();
      const msg = d.chatMessages.find((m) => m.id === messageId);
      if (!msg) notFound('message');
      ownSession(d, user, msg.sessionId);
      msg.reported = true;
      d.reports.push({ id: uuid(), messageId, reason: reason.slice(0, 200), createdAt: nowIso() });
      persist();
    },
  },

  /* ======================= WELLNESS ======================= */
  wellness: {
    async listMoods(days) {
      const user = await me(['student']);
      const d = await getDb();
      const cutoff = startOfDay(addDays(new Date(), -days + 1)).toISOString();
      await latency(120);
      return clone(d.moods.filter((m) => m.userId === user.id && m.createdAt >= cutoff).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    },
    async logMood(raw) {
      const input = validate(moodEntrySchema, raw);
      const user = await me(['student']);
      checkRateLimit('write', user.id);
      const d = await getDb();
      const entry = { id: uuid(), userId: user.id, ...input, mood: input.mood as 1 | 2 | 3 | 4 | 5, stress: input.stress as 1 | 2 | 3 | 4 | 5 | null, sleepQuality: input.sleepQuality as 1 | 2 | 3 | 4 | 5 | null, createdAt: nowIso() };
      d.moods.push(entry);
      persist();
      return clone(entry);
    },
    async listCheckins() {
      const user = await me(['student']);
      const d = await getDb();
      return clone(d.checkins.filter((c) => c.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    async submitCheckin(type, answers) {
      const user = await me(['student']);
      const def = getCheckin(type);
      if (!def) throw new AppError('validation', 'Unknown check-in.');
      for (const q of def.questions) {
        const v = answers[q.id];
        if (typeof v !== 'number' || !q.options.some((o) => o.value === v)) {
          throw new AppError('validation', 'Please answer every question.');
        }
      }
      checkRateLimit('write', user.id);
      const d = await getDb();
      const clean = Object.fromEntries(def.questions.map((q) => [q.id, answers[q.id]]));
      const result = { id: uuid(), userId: user.id, type, answers: clean, ...scoreCheckin(def, clean), createdAt: nowIso() };
      d.checkins.push(result);
      await latency(300);
      persist();
      return clone(result);
    },
    async listJournal() {
      const user = await me(['student']);
      const d = await getDb();
      return clone(d.journal.filter((j) => j.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    async saveJournal(raw) {
      const input = validate(journalSchema, raw);
      const user = await me(['student']);
      const d = await getDb();
      if (raw.id) {
        const entry = d.journal.find((j) => j.id === raw.id && j.userId === user.id);
        if (!entry) notFound('journal entry');
        Object.assign(entry, input, { updatedAt: nowIso() });
        persist();
        return clone(entry);
      }
      const entry = { id: uuid(), userId: user.id, ...input, createdAt: nowIso(), updatedAt: nowIso() };
      d.journal.push(entry);
      persist();
      return clone(entry);
    },
    async deleteJournal(id) {
      const user = await me(['student']);
      const d = await getDb();
      d.journal = d.journal.filter((j) => !(j.id === id && j.userId === user.id));
      persist();
    },

    async listExams() {
      const user = await me(['student']);
      return clone((await getDb()).exams.filter((e) => e.userId === user.id).sort((a, b) => a.examAt.localeCompare(b.examAt)));
    },
    async saveExam(raw) {
      const input = validate(examSchema, raw);
      const user = await me(['student']);
      checkRateLimit('write', user.id);
      const d = await getDb();
      if (raw.id) {
        const e = d.exams.find((x) => x.id === raw.id && x.userId === user.id);
        if (!e) notFound('exam');
        Object.assign(e, { ...input, examAt: new Date(input.examAt).toISOString() });
        persist();
        return clone(e);
      }
      const e = { id: uuid(), userId: user.id, ...input, examAt: new Date(input.examAt).toISOString(), createdAt: nowIso() };
      d.exams.push(e);
      persist();
      return clone(e);
    },
    async deleteExam(id) {
      const user = await me(['student']);
      const d = await getDb();
      d.exams = d.exams.filter((e) => !(e.id === id && e.userId === user.id));
      persist();
    },
    async listGoals() {
      const user = await me(['student']);
      return clone((await getDb()).goals.filter((g) => g.userId === user.id && !g.archived));
    },
    async saveGoal(raw) {
      const input = validate(goalSchema, raw);
      const user = await me(['student']);
      const d = await getDb();
      if (raw.id) {
        const g = d.goals.find((x) => x.id === raw.id && x.userId === user.id);
        if (!g) notFound('goal');
        Object.assign(g, input);
        persist();
        return clone(g);
      }
      if (d.goals.filter((g) => g.userId === user.id && !g.archived).length >= 8) throw new AppError('conflict', 'You can have up to 8 active goals.');
      const g = { id: uuid(), userId: user.id, ...input, createdAt: nowIso(), archived: false };
      d.goals.push(g);
      persist();
      return clone(g);
    },
    async archiveGoal(id) {
      const user = await me(['student']);
      const g = (await getDb()).goals.find((x) => x.id === id && x.userId === user.id);
      if (g) g.archived = true;
      persist();
    },
    async listGoalCheckins(days) {
      const user = await me(['student']);
      const cutoff = toLocalDateString(addDays(new Date(), -days + 1));
      return clone((await getDb()).goalCheckins.filter((c) => c.userId === user.id && c.day >= cutoff)).map(({ goalId, day }) => ({ goalId, day }));
    },
    async toggleGoalDay(goalId, day) {
      const user = await me(['student']);
      const d = await getDb();
      if (!d.goals.some((g) => g.id === goalId && g.userId === user.id)) notFound('goal');
      const i = d.goalCheckins.findIndex((c) => c.goalId === goalId && c.day === day);
      if (i >= 0) d.goalCheckins.splice(i, 1);
      else d.goalCheckins.push({ goalId, day, userId: user.id });
      persist();
      return i < 0;
    },
    async logActivity({ kind, refId, durationMin }) {
      const user = await me(['student']);
      checkRateLimit('write', user.id);
      (await getDb()).activities.push({ id: uuid(), userId: user.id, kind, refId, durationMin: Math.max(0, Math.min(240, Math.round(durationMin))), createdAt: nowIso() });
      persist();
    },
    async listActivities(days) {
      const user = await me(['student']);
      const cutoff = startOfDay(addDays(new Date(), -days + 1)).toISOString();
      return clone((await getDb()).activities.filter((a) => a.userId === user.id && a.createdAt >= cutoff));
    },
    async listChallengeEnrollments() {
      const user = await me(['student']);
      return clone((await getDb()).enrollments.filter((e) => e.userId === user.id)).map(({ challengeId, startedAt }) => ({ challengeId, startedAt }));
    },
    async joinChallenge(challengeId) {
      const user = await me(['student']);
      const d = await getDb();
      d.enrollments = d.enrollments.filter((e) => !(e.userId === user.id && e.challengeId === challengeId));
      d.enrollments.push({ userId: user.id, challengeId, startedAt: nowIso() });
      persist();
    },
    async leaveChallenge(challengeId) {
      const user = await me(['student']);
      const d = await getDb();
      d.enrollments = d.enrollments.filter((e) => !(e.userId === user.id && e.challengeId === challengeId));
      persist();
    },
  },

  /* ======================= CONTENT ======================= */
  content: {
    async listResources() {
      await me();
      const d = await getDb();
      await latency(150);
      return clone(d.resources.filter((r) => r.status === 'published'));
    },
    async getResource(id) {
      await me();
      const d = await getDb();
      const r = d.resources.find((x) => x.id === id && x.status === 'published');
      if (!r) notFound('resource');
      return clone(r);
    },
    async recordResourceView(id) {
      const d = await getDb();
      const r = d.resources.find((x) => x.id === id);
      if (r) {
        r.views += 1;
        persist();
      }
    },
    async listExercises() {
      await me();
      const d = await getDb();
      return clone(d.exercises.filter((e) => e.status === 'published'));
    },
    async getExercise(id) {
      await me();
      const d = await getDb();
      const e = d.exercises.find((x) => x.id === id);
      if (!e) notFound('exercise');
      return clone(e);
    },
    async listEmergencyContacts() {
      // Available without sign-in: crisis information must never be gated.
      const d = await getDb();
      return clone(d.emergencyContacts.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder));
    },
    async getSettings() {
      const d = await getDb();
      return clone(d.settings);
    },
    async listSupportServices() {
      const d = await getDb();
      return clone(d.supportServices.filter((x) => x.active).sort((a, b) => a.sortOrder - b.sortOrder));
    },
  },

  /* ======================= BOOKING (student self-service) ======================= */
  booking: {
    async listCounsellors() {
      await me();
      return (await getDb()).users
        .filter((u) => u.role === 'counsellor' && u.status === 'active')
        .map((u) => ({ id: u.id, fullName: u.fullName, title: u.title }));
    },
    async getSlots(counsellorId, fromDate, days) {
      await me();
      await latency(150);
      return computeSlots(await getDb(), counsellorId, fromDate, days);
    },
    async book(input) {
      const user = await me(['student']);
      checkRateLimit('counsellingRequest', user.id);
      const d = await getDb();
      const max = d.settings.maxActiveBookingsPerStudent ?? 2;
      const active = d.appointments.filter((a) => a.studentId === user.id && a.status === 'scheduled' && a.startsAt > nowIso()).length;
      if (active >= max) throw new AppError('conflict', `You already have ${active} upcoming session(s). Cancel or attend one before booking another.`);
      const day = toLocalDateString(new Date(input.startsAt));
      const slot = computeSlots(d, input.counsellorId, day, 1).find((x) => x.startsAt === new Date(input.startsAt).toISOString());
      if (!slot) throw new AppError('conflict', 'Sorry, that time is no longer available. Please choose another slot.');
      await latency(400);
      const c = d.users.find((u) => u.id === input.counsellorId)!;
      const hour = new Date(input.startsAt).getHours();
      const req: CounsellingRequest = {
        id: uuid(), studentId: user.id, studentName: user.fullName, studentEmail: user.email, reason: input.reason, preferredDate: day,
        preferredTime: hour < 12 ? 'morning' : hour < 16 ? 'afternoon' : 'evening', preferredMode: input.mode,
        details: input.details?.trim() ? input.details.trim().slice(0, 1000) : null, urgency: 'routine', status: 'scheduled',
        counsellorId: c.id, counsellorName: c.fullName, createdAt: nowIso(), updatedAt: nowIso(), isDemo: user.isDemo,
      };
      d.requests.push(req);
      const slotMin = d.settings.bookingSlotMinutes ?? 60;
      const appt = {
        id: uuid(), requestId: req.id, studentId: user.id, studentName: user.fullName, counsellorId: c.id, counsellorName: c.fullName,
        startsAt: slot.startsAt, durationMin: Math.min(slotMin - 10, 120), mode: input.mode,
        location: input.mode === 'in_person' ? 'Counselling Office, Student Affairs Block' : input.mode === 'video' ? 'Video link will be sent before the session' : 'Your counsellor will call you',
        status: 'scheduled' as const, reference: bookingReference(), createdAt: nowIso(), isDemo: user.isDemo,
      };
      d.appointments.push(appt);
      d.waitlist.filter((w) => w.studentId === user.id && (w.status === 'waiting' || w.status === 'notified')).forEach((w) => (w.status = 'booked'));
      notify(user.id, 'appointment', 'Booking confirmed', `Your session with ${c.fullName} is confirmed. Reference ${appt.reference}.`);
      notify(c.id, 'appointment', 'New booking', 'A student booked a session with you.');
      persist();
      return clone(appt);
    },
    async reschedule(appointmentId, startsAt) {
      const user = await me(['student']);
      const d = await getDb();
      const a = d.appointments.find((x) => x.id === appointmentId && x.studentId === user.id);
      if (!a) notFound('appointment');
      if (a.status !== 'scheduled' || a.startsAt <= nowIso()) throw new AppError('conflict', 'This appointment can no longer be rescheduled.');
      const slot = computeSlots(d, a.counsellorId, toLocalDateString(new Date(startsAt)), 1, a.id).find((x) => x.startsAt === new Date(startsAt).toISOString());
      if (!slot) throw new AppError('conflict', 'Sorry, that time is not available. Please choose another slot.');
      const freed = a.startsAt;
      a.startsAt = slot.startsAt;
      const r = d.requests.find((x) => x.id === a.requestId);
      if (r) r.preferredDate = toLocalDateString(new Date(slot.startsAt));
      notify(a.counsellorId, 'appointment', 'Booking rescheduled', 'A student moved their session to a new time.');
      notify(user.id, 'appointment', 'Booking rescheduled', `Your session has been moved. Reference ${a.reference}.`);
      notifyWaitlist(d, a.counsellorId, freed);
      persist();
      return clone(a);
    },
    async cancel(appointmentId) {
      const user = await me(['student']);
      const d = await getDb();
      const a = d.appointments.find((x) => x.id === appointmentId && x.studentId === user.id);
      if (!a) notFound('appointment');
      if (a.status !== 'scheduled' || a.startsAt <= nowIso()) throw new AppError('conflict', 'This appointment can no longer be cancelled.');
      a.status = 'cancelled';
      const r = d.requests.find((x) => x.id === a.requestId);
      if (r) r.status = 'cancelled';
      notify(a.counsellorId, 'appointment', 'Booking cancelled', 'A student cancelled an upcoming session.');
      notifyWaitlist(d, a.counsellorId, a.startsAt);
      persist();
    },
    async joinWaitlist({ counsellorId, preferredDate, reason }) {
      const user = await me(['student']);
      const d = await getDb();
      if (d.waitlist.filter((w) => w.studentId === user.id && (w.status === 'waiting' || w.status === 'notified')).length >= 2) {
        throw new AppError('conflict', 'You are already on the waiting list. We will notify you when a slot opens.');
      }
      const c = counsellorId ? d.users.find((u) => u.id === counsellorId) : null;
      const w = { id: uuid(), studentId: user.id, counsellorId, counsellorName: c?.fullName ?? null, preferredDate, reason, status: 'waiting' as const, createdAt: nowIso(), notifiedAt: null };
      d.waitlist.push(w);
      notify(user.id, 'counselling', 'Added to the waiting list', 'We will notify you as soon as a counselling slot opens.');
      persist();
      return clone(w);
    },
    async listWaitlist() {
      const user = await me(['student']);
      return clone((await getDb()).waitlist.filter((w) => w.studentId === user.id && (w.status === 'waiting' || w.status === 'notified')));
    },
    async leaveWaitlist(id) {
      const user = await me(['student']);
      const w = (await getDb()).waitlist.find((x) => x.id === id && x.studentId === user.id);
      if (!w) notFound('waiting-list entry');
      w.status = 'cancelled';
      persist();
    },
  },

  /* ======================= PEER SUPPORT (anonymous) ======================= */
  peer: {
    async listPosts(topic) {
      const user = await me();
      const d = await getDb();
      await latency(150);
      return d.peerPosts
        .filter((p) => (p.status === 'published' || (p.authorId === user.id && p.status !== 'removed')) && (!topic || p.topic === topic))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ authorId, riskLevel: _r, flags: _f, ...p }) => ({ ...clone(p), isMine: authorId === user.id }));
    },
    async getPost(id) {
      const user = await me();
      const d = await getDb();
      const p = d.peerPosts.find((x) => x.id === id && (x.status === 'published' || (x.authorId === user.id && x.status !== 'removed')));
      if (!p) throw new AppError('not_found', 'This post is not available.');
      const { authorId, riskLevel: _r, flags: _f, ...post } = p;
      return {
        post: { ...clone(post), isMine: authorId === user.id },
        comments: d.peerComments
          .filter((c) => c.postId === id && (c.status === 'published' || (c.authorId === user.id && c.status !== 'removed')))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map(({ authorId: aid, riskLevel: _rr, flags: _ff, ...c }) => ({ ...clone(c), isMine: aid === user.id })),
      };
    },
    async createPost(raw) {
      const input = validate(peerPostSchema, raw);
      const user = await me(['student']);
      checkRateLimit('report', user.id);
      const d = await getDb();
      const sc = screenPeerText(input.body);
      await latency(500);
      d.peerPosts.push({ id: uuid(), authorId: user.id, alias: randomAlias(), topic: input.topic, body: input.body, status: sc.status, commentCount: 0, riskLevel: sc.risk, flags: sc.flags, createdAt: nowIso() });
      if (sc.status === 'pending_review') {
        for (const m of d.users.filter((u) => (u.role === 'counsellor' || u.role === 'admin') && u.status === 'active')) {
          notify(m.id, 'system', sc.risk === 3 ? 'Urgent: post needs review' : 'Post awaiting review', 'An anonymous peer-support post was flagged for review.');
        }
      }
      if (sc.risk === 3) {
        d.safetyEvents.push({ level: 3, createdAt: nowIso() });
        notify(user.id, 'system', 'Support is available right now', 'Your post is being reviewed. If you are in danger, please use Emergency Support or contact the counselling office now.');
      }
      persist();
      return peerResult(sc.status, sc.risk);
    },
    async createComment(postId, body) {
      const text = validate(peerCommentSchema, body);
      const user = await me(['student']);
      checkRateLimit('report', user.id);
      const d = await getDb();
      const post = d.peerPosts.find((p) => p.id === postId && p.status === 'published');
      if (!post) throw new AppError('not_found', 'This post is not available.');
      const sc = screenPeerText(text);
      d.peerComments.push({ id: uuid(), postId, authorId: user.id, alias: post.authorId === user.id ? 'Original poster' : randomAlias(), body: text, status: sc.status, riskLevel: sc.risk, flags: sc.flags, createdAt: nowIso() });
      post.commentCount = d.peerComments.filter((c) => c.postId === postId && c.status === 'published').length;
      persist();
      return peerResult(sc.status, sc.risk);
    },
    async report(targetType, id, reason) {
      const user = await me();
      checkRateLimit('report', user.id);
      const d = await getDb();
      if (!d.peerReports.some((r) => r.targetType === targetType && r.targetId === id && r.reporterId === user.id)) {
        d.peerReports.push({ id: uuid(), targetType, targetId: id, reporterId: user.id, reason: reason.slice(0, 200), status: 'open', createdAt: nowIso() });
      }
      const open = d.peerReports.filter((r) => r.targetType === targetType && r.targetId === id && r.status === 'open').length;
      if (open >= 3) {
        const item = targetType === 'post' ? d.peerPosts.find((p) => p.id === id) : d.peerComments.find((c) => c.id === id);
        if (item && item.status === 'published') item.status = 'pending_review';
      }
      persist();
    },
    async deleteOwn(targetType, id) {
      const user = await me();
      const d = await getDb();
      const item = targetType === 'post' ? d.peerPosts.find((p) => p.id === id && p.authorId === user.id) : d.peerComments.find((c) => c.id === id && c.authorId === user.id);
      if (!item) notFound();
      item.status = 'removed';
      persist();
    },
    async moderationQueue() {
      await me(['counsellor', 'admin']);
      const d = await getDb();
      const reportsFor = (t: 'post' | 'comment', id: string) => d.peerReports.filter((r) => r.targetType === t && r.targetId === id && r.status === 'open');
      const items = [
        ...d.peerPosts.map((p) => ({ t: 'post' as const, x: p })),
        ...d.peerComments.map((c) => ({ t: 'comment' as const, x: c })),
      ]
        .filter(({ t, x }) => x.status === 'pending_review' || (x.status === 'published' && reportsFor(t, x.id).length > 0))
        .map(({ t, x }) => ({
          targetType: t, id: x.id, alias: x.alias, body: x.body, status: x.status, riskLevel: x.riskLevel, flags: x.flags,
          reportCount: reportsFor(t, x.id).length, reportReasons: reportsFor(t, x.id).map((r) => r.reason), createdAt: x.createdAt,
        }));
      return items.sort((a, b) => b.riskLevel - a.riskLevel || a.createdAt.localeCompare(b.createdAt));
    },
    async moderate(targetType, id, action) {
      const actor = await me(['counsellor', 'admin']);
      const d = await getDb();
      const item = targetType === 'post' ? d.peerPosts.find((p) => p.id === id) : d.peerComments.find((c) => c.id === id);
      if (!item) notFound();
      item.status = action === 'approve' ? 'published' : 'removed';
      d.peerReports.filter((r) => r.targetType === targetType && r.targetId === id).forEach((r) => (r.status = 'resolved'));
      if (targetType === 'comment') {
        const post = d.peerPosts.find((p) => p.id === (item as { postId: string }).postId);
        if (post) post.commentCount = d.peerComments.filter((c) => c.postId === post.id && c.status === 'published').length;
      }
      notify(item.authorId, 'system', action === 'approve' ? 'Your post is now visible' : 'Your post was removed',
        action === 'approve' ? `A moderator reviewed your anonymous ${targetType} and published it.` : `Your anonymous ${targetType} did not meet the community rules. If you need support, the counselling team is here for you.`);
      audit(actor, `peer.${action}`, targetType === 'post' ? 'Post' : 'Comment');
      persist();
    },
  },

  /* ======================= COUNSELLING (student) ======================= */
  counselling: {
    async listMyRequests() {
      const user = await me(['student']);
      const d = await getDb();
      await latency(150);
      return clone(d.requests.filter((r) => r.studentId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    async getRequest(id) {
      const user = await me(['student']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === id && x.studentId === user.id);
      if (!r) notFound('request');
      return clone(r);
    },
    async createRequest(raw) {
      const input = validate(counsellingRequestSchema, raw);
      const user = await me(['student']);
      checkRateLimit('counsellingRequest', user.id);
      const d = await getDb();
      const open = d.requests.filter((r) => r.studentId === user.id && ['pending', 'assigned'].includes(r.status));
      if (open.length >= 3) throw new AppError('conflict', 'You already have open requests. The counselling team will be in touch soon.');
      await latency(500);
      const req: CounsellingRequest = {
        id: uuid(),
        studentId: user.id,
        studentName: user.fullName,
        studentEmail: user.email,
        ...input,
        status: 'pending',
        counsellorId: null,
        counsellorName: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        isDemo: user.isDemo,
      };
      d.requests.push(req);
      notify(user.id, 'counselling', 'Request received', `Your counselling request (${REASON_LABEL[req.reason]}) has been submitted.`);
      for (const c of d.users.filter((u) => u.role === 'counsellor' && u.status === 'active')) {
        notify(c.id, 'counselling', input.urgency === 'priority' ? 'New priority request' : 'New counselling request', 'A new request is waiting in the queue.');
      }
      persist();
      return clone(req);
    },
    async cancelRequest(id) {
      const user = await me(['student']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === id && x.studentId === user.id);
      if (!r) notFound('request');
      if (['completed', 'cancelled'].includes(r.status)) throw new AppError('conflict', 'This request can no longer be cancelled.');
      r.status = 'cancelled';
      r.updatedAt = nowIso();
      for (const a of d.appointments.filter((x) => x.requestId === r.id && x.status === 'scheduled')) a.status = 'cancelled';
      if (r.counsellorId) notify(r.counsellorId, 'counselling', 'Request cancelled', 'A student cancelled their counselling request.');
      persist();
      return clone(r);
    },
    async listMyAppointments() {
      const user = await me(['student']);
      const d = await getDb();
      return clone(d.appointments.filter((a) => a.studentId === user.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
    },
  },

  /* ======================= NOTIFICATIONS ======================= */
  notifications: {
    async list() {
      const user = await me();
      const d = await getDb();
      return clone(d.notifications.filter((n) => n.userId === user.id).slice(0, 50));
    },
    async markRead(id) {
      const user = await me();
      const d = await getDb();
      const n = d.notifications.find((x) => x.id === id && x.userId === user.id);
      if (n) n.read = true;
      persist();
    },
    async markAllRead() {
      const user = await me();
      const d = await getDb();
      d.notifications.filter((n) => n.userId === user.id).forEach((n) => (n.read = true));
      persist();
    },
    async registerPushToken(token) {
      const user = await me();
      const d = await getDb();
      d.pushTokens = d.pushTokens.filter((t) => t.token !== token).concat({ token, userId: user.id });
      persist();
    },
  },

  /* ======================= COUNSELLOR ======================= */
  counsellor: {
    async dashboard() {
      const user = await me(['counsellor']);
      const d = await getDb();
      await latency(200);
      const mine = d.requests.filter((r) => r.counsellorId === user.id);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      return {
        pendingRequests: d.requests.filter((r) => r.status === 'pending' && !r.counsellorId).length,
        assignedStudents: new Set(mine.filter((r) => ['assigned', 'scheduled'].includes(r.status)).map((r) => r.studentId)).size,
        upcoming: clone(
          d.appointments
            .filter((a) => a.counsellorId === user.id && a.status === 'scheduled' && a.startsAt >= startOfDay().toISOString())
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
            .slice(0, 5),
        ),
        tasks: clone(d.tasks.filter((t) => t.counsellorId === user.id && !t.done).sort((a, b) => a.dueAt.localeCompare(b.dueAt))),
        recentRequests: [
          ...d.requests.filter((r) => r.status === 'pending' && !r.counsellorId).map(queueView),
          ...clone(mine),
        ]
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, 5),
        completedThisMonth: d.appointments.filter((a) => a.counsellorId === user.id && a.status === 'completed' && a.startsAt >= monthStart.toISOString()).length,
      };
    },

    async listRequests() {
      const user = await me(['counsellor']);
      const d = await getDb();
      await latency(150);
      return [
        ...d.requests.filter((r) => r.status === 'pending' && !r.counsellorId).map(queueView),
        ...clone(d.requests.filter((r) => r.counsellorId === user.id)),
      ].sort((a, b) => (a.urgency === b.urgency ? b.createdAt.localeCompare(a.createdAt) : a.urgency === 'priority' ? -1 : 1));
    },

    async getRequest(id) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === id);
      if (!r) notFound('request');
      if (r.counsellorId === user.id) return clone(r);
      if (r.status === 'pending' && !r.counsellorId) return queueView(r);
      throw new AppError('forbidden', 'This request is assigned to another counsellor.');
    },

    async acceptRequest(id) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === id);
      if (!r) notFound('request');
      if (r.counsellorId || r.status !== 'pending') throw new AppError('conflict', 'This request has already been accepted.');
      r.counsellorId = user.id;
      r.counsellorName = user.fullName;
      r.status = 'assigned';
      r.updatedAt = nowIso();
      notify(r.studentId, 'counselling', 'Counsellor assigned', `${user.fullName} will be supporting you and will propose a time shortly.`);
      audit(user, 'request.accept', 'Counselling request');
      persist();
      return clone(r);
    },

    async updateRequestStatus(id, status) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === id && x.counsellorId === user.id);
      if (!r) notFound('request');
      r.status = status;
      r.updatedAt = nowIso();
      if (status === 'cancelled' || status === 'completed') {
        for (const a of d.appointments.filter((x) => x.requestId === r.id && x.status === 'scheduled')) a.status = status === 'completed' ? 'completed' : 'cancelled';
      }
      notify(r.studentId, 'counselling', 'Request updated', `Your counselling request is now ${status}.`);
      audit(user, `request.${status}`, 'Counselling request');
      persist();
      return clone(r);
    },

    async scheduleAppointment(raw) {
      const input = validate(scheduleAppointmentSchema, raw);
      const user = await me(['counsellor']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === input.requestId && x.counsellorId === user.id);
      if (!r) throw new AppError('forbidden', 'Accept this request before scheduling.');
      const start = new Date(input.startsAt).getTime();
      const end = start + input.durationMin * 60000;
      const clash = d.appointments.some((a) => {
        if (a.counsellorId !== user.id || a.status !== 'scheduled') return false;
        const s = new Date(a.startsAt).getTime();
        return start < s + a.durationMin * 60000 && s < end;
      });
      if (clash) throw new AppError('conflict', 'You already have an appointment at that time.');
      await latency(400);
      for (const a of d.appointments.filter((x) => x.requestId === r.id && x.status === 'scheduled')) a.status = 'cancelled';
      const appt = {
        id: uuid(),
        requestId: r.id,
        studentId: r.studentId,
        studentName: r.studentName,
        counsellorId: user.id,
        counsellorName: user.fullName,
        startsAt: new Date(input.startsAt).toISOString(),
        durationMin: input.durationMin,
        mode: input.mode,
        location: input.location,
        status: 'scheduled' as const,
        reference: bookingReference(),
        createdAt: nowIso(),
        isDemo: r.isDemo,
      };
      d.appointments.push(appt);
      r.status = 'scheduled';
      r.updatedAt = nowIso();
      notify(r.studentId, 'appointment', 'Appointment scheduled', `Your counselling session with ${user.fullName} has been scheduled.`);
      audit(user, 'request.schedule', 'Counselling request');
      persist();
      return clone(appt);
    },

    async listAppointments() {
      const user = await me(['counsellor']);
      const d = await getDb();
      return clone(d.appointments.filter((a) => a.counsellorId === user.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
    },

    async updateAppointmentStatus(id, status) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const a = d.appointments.find((x) => x.id === id && x.counsellorId === user.id);
      if (!a) notFound('appointment');
      a.status = status;
      const r = d.requests.find((x) => x.id === a.requestId);
      if (r && status === 'completed') r.status = 'completed';
      if (r && status === 'cancelled') r.status = 'assigned';
      if (r) r.updatedAt = nowIso();
      notify(a.studentId, 'appointment', status === 'completed' ? 'Session completed' : 'Appointment cancelled', status === 'completed' ? 'Thank you for attending your counselling session.' : 'Your counsellor will propose a new time.');
      persist();
      return clone(a);
    },

    async listStudents() {
      const user = await me(['counsellor']);
      const d = await getDb();
      const ids = [...new Set(d.requests.filter((r) => r.counsellorId === user.id).map((r) => r.studentId))];
      return ids.filter((sid) => d.users.some((u) => u.id === sid)).map((sid) => studentCase(d, sid, user.id));
    },

    async getStudent(studentId) {
      const user = await me(['counsellor']);
      return studentCase(await getDb(), studentId, user.id);
    },

    async listTasks() {
      const user = await me(['counsellor']);
      const d = await getDb();
      return clone(d.tasks.filter((t) => t.counsellorId === user.id).sort((a, b) => Number(a.done) - Number(b.done) || a.dueAt.localeCompare(b.dueAt)));
    },

    async addTask({ studentId, title, dueAt }) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const sc = studentCase(d, studentId, user.id);
      const clean = title.trim().slice(0, 120);
      if (clean.length < 3) throw new AppError('validation', 'Add a short task description.');
      const task = { id: uuid(), counsellorId: user.id, studentId, studentName: sc.studentName, title: clean, dueAt, done: false };
      d.tasks.push(task);
      persist();
      return clone(task);
    },

    async toggleTask(id) {
      const user = await me(['counsellor']);
      const d = await getDb();
      const t = d.tasks.find((x) => x.id === id && x.counsellorId === user.id);
      if (!t) notFound('task');
      t.done = !t.done;
      persist();
      return clone(t);
    },

    async getAvailability() {
      const user = await me(['counsellor']);
      const d = await getDb();
      return clone(d.availability[user.id] ?? []);
    },

    async setAvailability(slots) {
      const input = validate(availabilitySchema, slots);
      const user = await me(['counsellor']);
      const d = await getDb();
      d.availability[user.id] = input as typeof slots;
      persist();
      return clone(d.availability[user.id]);
    },

    async listBlocks() {
      const user = await me(['counsellor']);
      return clone((await getDb()).blocks.filter((b) => b.counsellorId === user.id && b.endsAt > nowIso()).sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
    },
    async addBlock(raw) {
      const input = validate(blockSchema, raw);
      const user = await me(['counsellor']);
      const d = await getDb();
      const s0 = +new Date(input.startsAt);
      const e0 = +new Date(input.endsAt);
      if (e0 <= Date.now()) throw new AppError('validation', 'Choose a time in the future.');
      const conflicts = d.appointments.filter((a) => a.counsellorId === user.id && a.status === 'scheduled' && overlaps(s0, e0, +new Date(a.startsAt), +new Date(a.startsAt) + a.durationMin * 60_000)).length;
      if (conflicts) throw new AppError('conflict', `You have ${conflicts} booked session(s) in this period. Reschedule or cancel them first.`);
      const b = { id: uuid(), counsellorId: user.id, startsAt: new Date(s0).toISOString(), endsAt: new Date(e0).toISOString(), reason: input.reason };
      d.blocks.push(b);
      persist();
      return clone(b);
    },
    async removeBlock(id) {
      const user = await me(['counsellor']);
      const d = await getDb();
      d.blocks = d.blocks.filter((b) => !(b.id === id && b.counsellorId === user.id));
      persist();
    },
    async stats() {
      const user = await me(['counsellor']);
      const d = await getDb();
      const mine = d.appointments.filter((a) => a.counsellorId === user.id);
      const weekStart = startOfDay(new Date());
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      const sessionsByWeek = Array.from({ length: 8 }, (_, i) => {
        const from = addDays(weekStart, (i - 7) * 7);
        const to = addDays(from, 7);
        return {
          label: `${from.getDate()} ${from.toLocaleString('en', { month: 'short' })}`,
          value: mine.filter((a) => a.status !== 'cancelled' && a.startsAt >= from.toISOString() && a.startsAt < to.toISOString()).length,
        };
      });
      const reasonCounts = new Map<string, number>();
      d.requests.filter((r) => r.counsellorId === user.id).forEach((r) => reasonCounts.set(REASON_LABEL[r.reason], (reasonCounts.get(REASON_LABEL[r.reason]) ?? 0) + 1));
      const ago30 = addDays(new Date(), -30).toISOString();
      return {
        sessionsByWeek,
        reasons: [...reasonCounts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
        upcomingThisWeek: mine.filter((a) => a.status === 'scheduled' && a.startsAt >= nowIso() && a.startsAt < addDays(weekStart, 7).toISOString()).length,
        completedLast30: mine.filter((a) => a.status === 'completed' && a.startsAt >= ago30).length,
        cancelledLast30: mine.filter((a) => a.status === 'cancelled' && a.startsAt >= ago30).length,
        waitlistCount: d.waitlist.filter((w) => w.status === 'waiting' && (!w.counsellorId || w.counsellorId === user.id)).length,
        minimumGroupSize: 5,
      };
    },
  },

  /* ======================= ADMIN ======================= */
  admin: {
    async stats() {
      await me(['admin']);
      const d = await getDb();
      await latency(250);
      const students = d.users.filter((u) => u.role === 'student');
      const cutoff30 = addDays(new Date(), -30).toISOString();

      const weekly: AdminStats['weeklyCheckins'] = [];
      for (let i = 6; i >= 0; i--) {
        const day = startOfDay(addDays(new Date(), -i));
        const next = addDays(day, 1);
        weekly.push({
          label: weekdayShort(day),
          value:
            d.checkins.filter((c) => c.createdAt >= day.toISOString() && c.createdAt < next.toISOString()).length +
            d.moods.filter((m) => m.createdAt >= day.toISOString() && m.createdAt < next.toISOString()).length,
        });
      }

      const byReason = Object.entries(REASON_LABEL).map(([k, label]) => ({ label, value: d.requests.filter((r) => r.reason === k).length }));

      const recentMoods = d.moods.filter((m) => m.createdAt >= cutoff30);
      const moodDistribution =
        recentMoods.length >= MIN_GROUP
          ? ([1, 2, 3, 4, 5] as const).map((m) => ({ label: MOOD_LABEL[m], value: recentMoods.filter((x) => x.mood === m).length }))
          : [];

      return {
        totalStudents: students.length,
        activeStudents: students.filter((s) => s.status === 'active' && (s.lastActiveAt ?? '') >= cutoff30).length,
        totalCounsellors: d.users.filter((u) => u.role === 'counsellor').length,
        counsellingRequests: d.requests.length,
        pendingRequests: d.requests.filter((r) => r.status === 'pending').length,
        completedSessions: d.appointments.filter((a) => a.status === 'completed').length,
        wellnessCheckins: d.checkins.length,
        resourceViews: d.resources.reduce((s, r) => s + r.views, 0),
        aiConversations: d.chatSessions.length,
        crisisEscalations: d.safetyEvents.filter((e) => e.level === 3).length,
        weeklyCheckins: weekly,
        requestsByReason: d.requests.length >= MIN_GROUP ? byReason : [],
        moodDistribution,
        topResources: [...d.resources].sort((a, b) => b.views - a.views).slice(0, 5).map((r) => ({ id: r.id, title: r.title, views: r.views })),
        minimumGroupSize: MIN_GROUP,
      };
    },

    async listUsers(role) {
      await me(['admin']);
      const d = await getDb();
      return d.users.filter((u) => !role || u.role === role).map(toProfile).sort((a, b) => a.fullName.localeCompare(b.fullName));
    },

    async getUser(id) {
      await me(['admin']);
      const u = (await getDb()).users.find((x) => x.id === id);
      if (!u) notFound('user');
      return toProfile(u);
    },

    async setUserStatus(id, status) {
      const admin = await me(['admin']);
      if (id === admin.id) throw new AppError('forbidden', 'You cannot change the status of your own account.');
      const u = (await getDb()).users.find((x) => x.id === id);
      if (!u) notFound('user');
      u.status = status;
      audit(admin, status === 'active' ? 'user.activate' : 'user.deactivate', u.fullName);
      persist();
      return toProfile(u);
    },

    async setUserRole(id, role) {
      const admin = await me(['admin']);
      if (id === admin.id) throw new AppError('forbidden', 'You cannot change your own role.');
      const u = (await getDb()).users.find((x) => x.id === id);
      if (!u) notFound('user');
      u.role = role;
      audit(admin, 'user.role_change', `${u.fullName} → ${role}`);
      persist();
      return toProfile(u);
    },

    async listRequests() {
      await me(['admin']);
      const d = await getDb();
      // Admins coordinate requests but do not see the student's free-text details.
      return clone(d.requests)
        .map((r) => ({ ...r, details: null }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listCounsellors() {
      await me(['admin']);
      return (await getDb()).users.filter((u) => u.role === 'counsellor' && u.status === 'active').map(toProfile);
    },

    async assignRequest(requestId, counsellorId) {
      const admin = await me(['admin']);
      const d = await getDb();
      const r = d.requests.find((x) => x.id === requestId);
      const c = d.users.find((u) => u.id === counsellorId && u.role === 'counsellor');
      if (!r) notFound('request');
      if (!c) notFound('counsellor');
      if (['completed', 'cancelled'].includes(r.status)) throw new AppError('conflict', 'This request is already closed.');
      r.counsellorId = c.id;
      r.counsellorName = c.fullName;
      if (r.status === 'pending') r.status = 'assigned';
      r.updatedAt = nowIso();
      notify(c.id, 'counselling', 'Request assigned to you', 'An administrator assigned a counselling request to you.');
      notify(r.studentId, 'counselling', 'Counsellor assigned', `${c.fullName} will be supporting you.`);
      audit(admin, 'request.assign', `→ ${c.fullName}`);
      persist();
      return { ...clone(r), details: null };
    },

    async listAppointments() {
      await me(['admin']);
      return clone((await getDb()).appointments).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    },

    async listResources() {
      await me(['admin']);
      return clone((await getDb()).resources).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async saveResource(raw, id) {
      const input = validate(resourceSchema, raw);
      const admin = await me(['admin']);
      checkRateLimit('write', admin.id);
      const d = await getDb();
      if (id) {
        const r = d.resources.find((x) => x.id === id);
        if (!r) notFound('resource');
        Object.assign(r, input, { updatedAt: nowIso() });
        audit(admin, input.status === 'published' ? 'resource.publish' : 'resource.update', r.title);
        persist();
        return clone(r);
      }
      const r = { id: uuid(), ...input, views: 0, updatedAt: nowIso(), isDemo: false };
      d.resources.push(r);
      audit(admin, 'resource.create', r.title);
      persist();
      return clone(r);
    },

    async deleteResource(id) {
      const admin = await me(['admin']);
      const d = await getDb();
      const r = d.resources.find((x) => x.id === id);
      d.resources = d.resources.filter((x) => x.id !== id);
      d.resources.forEach((x) => (x.relatedIds = x.relatedIds.filter((rid) => rid !== id)));
      if (r) audit(admin, 'resource.delete', r.title);
      persist();
    },

    async listExercises() {
      await me(['admin']);
      return clone((await getDb()).exercises);
    },

    async setExerciseStatus(id, status) {
      const admin = await me(['admin']);
      const e = (await getDb()).exercises.find((x) => x.id === id);
      if (!e) notFound('exercise');
      e.status = status;
      audit(admin, `exercise.${status}`, e.title);
      persist();
      return clone(e);
    },

    async listEmergencyContacts() {
      await me(['admin']);
      return clone((await getDb()).emergencyContacts).sort((a, b) => a.sortOrder - b.sortOrder);
    },

    async saveEmergencyContact(raw, id) {
      const input = validate(emergencyContactSchema, raw);
      const admin = await me(['admin']);
      const d = await getDb();
      if (id) {
        const c = d.emergencyContacts.find((x) => x.id === id);
        if (!c) notFound('contact');
        Object.assign(c, input);
        audit(admin, 'emergency_contact.update', c.label);
        persist();
        return clone(c);
      }
      const c = { id: uuid(), ...input };
      d.emergencyContacts.push(c);
      audit(admin, 'emergency_contact.create', c.label);
      persist();
      return clone(c);
    },

    async deleteEmergencyContact(id) {
      const admin = await me(['admin']);
      const d = await getDb();
      if (d.emergencyContacts.filter((c) => c.active && c.id !== id).length === 0) {
        throw new AppError('conflict', 'At least one active emergency contact must remain.');
      }
      d.emergencyContacts = d.emergencyContacts.filter((c) => c.id !== id);
      audit(admin, 'emergency_contact.delete', 'Emergency contact');
      persist();
    },

    async getSettings() {
      await me(['admin']);
      return clone((await getDb()).settings);
    },

    async updateSettings(raw) {
      const input = validate(adminSettingsSchema, raw);
      const admin = await me(['admin']);
      const d = await getDb();
      d.settings = { ...d.settings, ...input, updatedAt: nowIso() };
      audit(admin, 'settings.update', 'App settings');
      persist();
      return clone(d.settings);
    },

    async auditLog() {
      await me(['admin']);
      return clone((await getDb()).audit.slice(0, 100));
    },

    async listSupportServices() {
      await me(['admin']);
      return clone((await getDb()).supportServices).sort((a, b) => a.sortOrder - b.sortOrder);
    },
    async saveSupportService(raw, id) {
      const input = validate(supportServiceSchema, raw);
      const admin = await me(['admin']);
      const d = await getDb();
      if (id) {
        const svc = d.supportServices.find((x) => x.id === id);
        if (!svc) notFound('service');
        Object.assign(svc, input);
        audit(admin, 'support-services.update', svc.name);
        persist();
        return clone(svc);
      }
      const svc = { id: uuid(), ...input };
      d.supportServices.push(svc);
      audit(admin, 'support-services.insert', svc.name);
      persist();
      return clone(svc);
    },
    async deleteSupportService(id) {
      const admin = await me(['admin']);
      const d = await getDb();
      const svc = d.supportServices.find((x) => x.id === id);
      d.supportServices = d.supportServices.filter((x) => x.id !== id);
      if (svc) audit(admin, 'support-services.delete', svc.name);
      persist();
    },
  },
};

/** Restores the demo database to its original state (Profile → Data management in mock mode). */
export async function resetMockData() {
  db = buildSeed(await hashPassword(DEMO_PASSWORD));
  ephemeralSessions.clear();
  await AsyncStorage.setItem(DB_KEY, JSON.stringify(db));
}
