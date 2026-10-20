/* eslint-disable @typescript-eslint/no-explicit-any */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FunctionsHttpError, type PostgrestError } from '@supabase/supabase-js';

import { getCheckin } from '@/data/checkins';
import { DEFAULT_PREFERENCES, mergePreferences } from '@/data/defaults';
import { addDays, startOfDay, toLocalDateString } from '@/lib/dates';
import { AppError } from '@/lib/errors';
import { uuid } from '@/lib/ids';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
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
import type { ChatMessage, CounsellingRequest, Profile, StudentCase } from '@/types/domain';
import type { UmmaApi } from '../types';
import { supabase } from './client';
import * as M from './mappers';

/* ---------------------------------------------------------------------------
 * Error mapping — database messages raised by our functions are already
 * user-friendly; everything else is replaced with a generic message.
 * ------------------------------------------------------------------------- */

function fromPostgrest(err: PostgrestError | null | undefined): AppError | null {
  if (!err) return null;
  const msg = err.message ?? '';
  if (err.code === 'P0429') return new AppError('rate_limited', msg);
  if (err.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return new AppError('forbidden', /permission denied|row-level/i.test(msg) ? 'You do not have permission to do that.' : msg);
  }
  if (err.code === 'PGRST301' || /JWT/i.test(msg)) return new AppError('auth', 'Your session has ended. Please sign in again.');
  if (err.code === 'PGRST116') return new AppError('not_found', 'That item could not be found.');
  if (err.code === '23514' || err.code === '22P02' || err.code === '23502') return new AppError('validation', 'Please check the information you entered.');
  if (err.code === '23505') return new AppError('conflict', 'That already exists.');
  if (err.code === 'P0001') return new AppError('validation', msg); // RAISE EXCEPTION from our functions
  if (/fetch|network/i.test(msg)) return new AppError('network', 'We could not reach the server. Check your connection and try again.');
  logger.warn('api.db_error', { code: err.code });
  return new AppError('unknown', 'Something went wrong. Please try again.');
}

function must<T>(res: { data: T; error: PostgrestError | null }): NonNullable<T> {
  const e = fromPostgrest(res.error);
  if (e) throw e;
  return res.data as NonNullable<T>;
}

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let payload: any = null;
      try {
        payload = await error.context.json();
      } catch {
        // ignore
      }
      const e = payload?.error;
      const status = error.context.status as number;
      const code =
        status === 401 ? 'auth' : status === 403 ? 'forbidden' : status === 429 ? 'rate_limited' : status === 400 ? 'validation' : status === 409 ? 'conflict' : status === 503 ? 'unavailable' : 'unknown';
      throw new AppError(code as AppError['code'], e?.message ?? 'Something went wrong. Please try again.', { fieldErrors: e?.fieldErrors, retryAfterSec: e?.retryAfterSec });
    }
    throw new AppError('network', 'We could not reach UMMABot. Check your connection and try again.');
  }
  return data as T;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new AppError('auth', 'Your session has ended. Please sign in again.');
  return id;
}

async function loadProfile(id: string): Promise<Profile> {
  return M.toProfile(must(await supabase.from('profiles').select('*').eq('id', id).single()));
}

/** Public content only: falls back to the last good copy when offline. Never used for private data. */
async function withOfflineCache<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const k = `ummabot.cache.${key}`;
  try {
    const value = await fn();
    void AsyncStorage.setItem(k, JSON.stringify(value)).catch(() => undefined);
    return value;
  } catch (err) {
    if (err instanceof AppError && err.code !== 'network') throw err;
    const cached = await AsyncStorage.getItem(k).catch(() => null);
    if (cached) return JSON.parse(cached) as T;
    throw err;
  }
}

const REQUEST_SELECT = '*, student:profiles!counselling_requests_student_id_fkey(full_name,email), counsellor:profiles!counselling_requests_counsellor_id_fkey(full_name)';
const APPT_SELECT = '*, student:profiles!appointments_student_id_fkey(full_name), counsellor:profiles!appointments_counsellor_id_fkey(full_name)';

/* Ephemeral conversations (chat history OFF) live only in memory on the device. */
const ephemeral = new Map<string, ChatMessage[]>();

/* ======================================================================= */

export const supabaseApi: UmmaApi = {
  mode: 'supabase',

  auth: {
    async restore() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return null;
      try {
        const p = await loadProfile(data.session.user.id);
        if (p.status !== 'active') {
          await supabase.auth.signOut({ scope: 'local' });
          return null;
        }
        void supabase.rpc('mark_active');
        return p;
      } catch (err) {
        if (err instanceof AppError && err.code === 'network') throw err;
        await supabase.auth.signOut({ scope: 'local' });
        return null;
      }
    },

    async signIn(email, password) {
      const input = validate(loginSchema, { email, password });
      checkRateLimit('login', input.email);
      const { data, error } = await supabase.auth.signInWithPassword(input);
      if (error || !data.user) {
        if (/confirm/i.test(error?.message ?? '')) throw new AppError('auth', 'Please confirm your email address first. Check your inbox for the link.');
        if (/fetch|network/i.test(error?.message ?? '')) throw new AppError('network', 'We could not reach the server. Check your connection and try again.');
        throw new AppError('auth', 'Incorrect email or password.');
      }
      const p = await loadProfile(data.user.id);
      if (p.status !== 'active') {
        await supabase.auth.signOut({ scope: 'local' });
        throw new AppError('forbidden', 'This account has been deactivated. Contact the university support office.');
      }
      void supabase.rpc('mark_active');
      logger.info('auth.sign_in', { role: p.role });
      return p;
    },

    async signUp(raw) {
      const input = validate(registerSchema, raw);
      checkRateLimit('register');
      const { data, error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          emailRedirectTo: 'ummabot://login',
          data: { full_name: input.fullName, student_id: input.studentId ?? null, accepted_terms: true, preferences: DEFAULT_PREFERENCES },
        },
      });
      if (error) {
        if (/registered|exists/i.test(error.message)) {
          throw new AppError('conflict', 'An account with this email already exists. Try signing in instead.', { fieldErrors: { email: 'An account with this email already exists.' } });
        }
        if (/password/i.test(error.message)) throw new AppError('validation', error.message, { fieldErrors: { password: error.message } });
        throw new AppError('unknown', 'We could not create your account. Please try again.');
      }
      if (data.session && data.user) return { profile: await loadProfile(data.user.id), needsEmailConfirmation: false };
      // Accounts are active immediately (no email confirmation); sign in if no session was returned.
      const signedIn = await supabase.auth.signInWithPassword({ email: input.email, password: input.password });
      if (signedIn.error || !signedIn.data.user) return { profile: null, needsEmailConfirmation: true };
      return { profile: await loadProfile(signedIn.data.user.id), needsEmailConfirmation: false };
    },

    async sendPasswordReset(email) {
      const input = validate(forgotPasswordSchema, { email });
      checkRateLimit('passwordReset', input.email);
      // Errors are swallowed deliberately: never reveal whether an account exists.
      await supabase.auth.resetPasswordForEmail(input.email, { redirectTo: 'ummabot://reset-password' });
    },

    async completePasswordReset(url, newPassword) {
      validate(passwordSchema, newPassword);
      const params = new URLSearchParams((url.split('#')[1] ?? url.split('?')[1] ?? '').replace(/^\?/, ''));
      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');
      if (!access_token || !refresh_token) throw new AppError('validation', 'This reset link is invalid or has expired. Request a new one.');
      const s = await supabase.auth.setSession({ access_token, refresh_token });
      if (s.error) throw new AppError('auth', 'This reset link is invalid or has expired. Request a new one.');
      const u = await supabase.auth.updateUser({ password: newPassword });
      if (u.error) throw new AppError('validation', u.error.message);
      await supabase.auth.signOut({ scope: 'local' });
    },

    async changePassword(currentPassword, newPassword) {
      validate(passwordSchema, newPassword);
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email;
      if (!email) throw new AppError('auth', 'Your session has ended. Please sign in again.');
      const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (check.error) throw new AppError('auth', 'Your current password is incorrect.', { fieldErrors: { currentPassword: 'Incorrect password.' } });
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new AppError('validation', error.message, { fieldErrors: { newPassword: error.message } });
    },

    async signOut() {
      ephemeral.clear();
      await supabase.auth.signOut({ scope: 'local' });
    },

  },

  profile: {
    async get() {
      return loadProfile(await uid());
    },
    async update(raw) {
      const input = validate(profileUpdateSchema, raw);
      const id = await uid();
      const row = must(
        await supabase
          .from('profiles')
          .update({ full_name: input.fullName, phone: input.phone, programme: input.programme, faculty: input.faculty, year_of_study: input.yearOfStudy })
          .eq('id', id)
          .select('*')
          .single(),
      );
      return M.toProfile(row);
    },
    async updatePreferences(patch) {
      const current = await this.get();
      const next = mergePreferences(current.preferences, patch);
      const row = must(await supabase.from('profiles').update({ preferences: next }).eq('id', current.id).select('*').single());
      return M.toProfile(row);
    },
    async completeOnboarding() {
      const id = await uid();
      return M.toProfile(must(await supabase.from('profiles').update({ onboarding_completed: true }).eq('id', id).select('*').single()));
    },
    async exportMyData() {
      return JSON.stringify(must(await supabase.rpc('export_my_data')), null, 2);
    },
  },

  chat: {
    async listSessions() {
      const id = await uid();
      const rows = must(await supabase.from('chat_sessions').select('*').eq('user_id', id).order('updated_at', { ascending: false }).limit(100));
      return rows.map(M.toSession);
    },
    async getMessages(sessionId) {
      if (sessionId.startsWith('ephemeral-')) return [...(ephemeral.get(sessionId) ?? [])];
      const rows = must(await supabase.from('chat_messages').select('*').eq('session_id', sessionId).order('created_at', { ascending: true }).limit(500));
      return rows.map(M.toMessage);
    },
    async send(raw) {
      const input = validate(chatMessageSchema, raw);
      checkRateLimit('chat');
      const isEphemeral = input.sessionId?.startsWith('ephemeral-');
      const history = isEphemeral
        ? (ephemeral.get(input.sessionId!) ?? []).slice(-12).map((m) => ({ role: m.role, content: m.content }))
        : undefined;
      const res = await invoke<any>('chat', { sessionId: input.sessionId, content: input.content, topic: input.topic ?? null, history, audio: input.audio });
      const userMessage = M.toMessage(res.userMessage);
      const assistantMessage = M.toMessage(res.assistantMessage);
      const session = M.toSession(res.session);
      if (session.id.startsWith('ephemeral-')) {
        ephemeral.set(session.id, [...(ephemeral.get(session.id) ?? []), userMessage, assistantMessage]);
      }
      return { userMessage, assistantMessage, riskLevel: res.riskLevel, session };
    },
    async renameSession(sessionId, title) {
      const input = validate(renameSessionSchema, { title });
      return M.toSession(must(await supabase.from('chat_sessions').update({ title: input.title }).eq('id', sessionId).select('*').single()));
    },
    async deleteSession(sessionId) {
      if (sessionId.startsWith('ephemeral-')) return void ephemeral.delete(sessionId);
      must(await supabase.from('chat_sessions').delete().eq('id', sessionId));
    },
    async clearSession(sessionId) {
      if (sessionId.startsWith('ephemeral-')) return void ephemeral.set(sessionId, []);
      must(await supabase.from('chat_messages').delete().eq('session_id', sessionId));
      must(await supabase.from('chat_sessions').update({ last_message_preview: null }).eq('id', sessionId));
    },
    async deleteAllSessions() {
      ephemeral.clear();
      const id = await uid();
      must(await supabase.from('chat_sessions').delete().eq('user_id', id));
    },
    async reportMessage(messageId, reason) {
      checkRateLimit('report');
      must(await supabase.rpc('report_message', { p_message_id: messageId, p_reason: reason }));
    },
  },

  wellness: {
    async listMoods(days) {
      const id = await uid();
      const cutoff = startOfDay(addDays(new Date(), -days + 1)).toISOString();
      const rows = must(await supabase.from('mood_entries').select('*').eq('user_id', id).gte('created_at', cutoff).order('created_at', { ascending: true }));
      return rows.map(M.toMood);
    },
    async logMood(raw) {
      const input = validate(moodEntrySchema, raw);
      checkRateLimit('write');
      const id = await uid();
      const row = must(
        await supabase.from('mood_entries').insert({ user_id: id, mood: input.mood, stress: input.stress, sleep_quality: input.sleepQuality, note: input.note }).select('*').single(),
      );
      return M.toMood(row);
    },
    async listCheckins() {
      const id = await uid();
      return must(await supabase.from('wellness_checkins').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(100)).map(M.toCheckin);
    },
    async submitCheckin(type, answers) {
      const def = getCheckin(type);
      if (!def) throw new AppError('validation', 'Unknown check-in.');
      for (const q of def.questions) {
        if (!q.options.some((o) => o.value === answers[q.id])) throw new AppError('validation', 'Please answer every question.');
      }
      checkRateLimit('write');
      const id = await uid();
      const clean = Object.fromEntries(def.questions.map((q) => [q.id, answers[q.id]]));
      // Score and band are computed by a database trigger, not trusted from the client.
      return M.toCheckin(must(await supabase.from('wellness_checkins').insert({ user_id: id, type, answers: clean }).select('*').single()));
    },
    async listJournal() {
      const id = await uid();
      return must(await supabase.from('journal_entries').select('*').eq('user_id', id).order('created_at', { ascending: false })).map(M.toJournal);
    },
    async saveJournal(raw) {
      const input = validate(journalSchema, raw);
      checkRateLimit('write');
      if (raw.id) {
        return M.toJournal(must(await supabase.from('journal_entries').update({ title: input.title, body: input.body, updated_at: new Date().toISOString() }).eq('id', raw.id).select('*').single()));
      }
      const id = await uid();
      return M.toJournal(must(await supabase.from('journal_entries').insert({ user_id: id, title: input.title, body: input.body }).select('*').single()));
    },
    async deleteJournal(id) {
      must(await supabase.from('journal_entries').delete().eq('id', id));
    },
    async listExams() {
      const id = await uid();
      return must(await supabase.from('exams').select('*').eq('user_id', id).order('exam_at')).map(M.toExam);
    },
    async saveExam(raw) {
      const input = validate(examSchema, raw);
      checkRateLimit('write');
      const row = { title: input.title, exam_at: new Date(input.examAt).toISOString(), location: input.location };
      if (raw.id) return M.toExam(must(await supabase.from('exams').update(row).eq('id', raw.id).select('*').single()));
      return M.toExam(must(await supabase.from('exams').insert({ ...row, user_id: await uid() }).select('*').single()));
    },
    async deleteExam(id) {
      must(await supabase.from('exams').delete().eq('id', id));
    },
    async listGoals() {
      const id = await uid();
      return must(await supabase.from('goals').select('*').eq('user_id', id).eq('archived', false).order('created_at')).map(M.toGoal);
    },
    async saveGoal(raw) {
      const input = validate(goalSchema, raw);
      const row = { title: input.title, target_per_week: input.targetPerWeek };
      if (raw.id) return M.toGoal(must(await supabase.from('goals').update(row).eq('id', raw.id).select('*').single()));
      return M.toGoal(must(await supabase.from('goals').insert({ ...row, user_id: await uid() }).select('*').single()));
    },
    async archiveGoal(id) {
      must(await supabase.from('goals').update({ archived: true }).eq('id', id));
    },
    async listGoalCheckins(days) {
      const id = await uid();
      const cutoff = toLocalDateString(addDays(new Date(), -days + 1));
      return must(await supabase.from('goal_checkins').select('goal_id, day').eq('user_id', id).gte('day', cutoff)).map((r: any) => ({ goalId: r.goal_id, day: r.day }));
    },
    async toggleGoalDay(goalId, day) {
      const id = await uid();
      const existing = await supabase.from('goal_checkins').select('goal_id').eq('goal_id', goalId).eq('day', day).maybeSingle();
      if (existing.data) {
        must(await supabase.from('goal_checkins').delete().eq('goal_id', goalId).eq('day', day));
        return false;
      }
      must(await supabase.from('goal_checkins').insert({ goal_id: goalId, user_id: id, day }));
      return true;
    },
    async logActivity({ kind, refId, durationMin }) {
      const id = await uid();
      must(await supabase.from('activity_completions').insert({ user_id: id, kind, ref_id: refId, duration_min: Math.max(0, Math.min(240, Math.round(durationMin))) }));
    },
    async listActivities(days) {
      const id = await uid();
      const cutoff = startOfDay(addDays(new Date(), -days + 1)).toISOString();
      return must(await supabase.from('activity_completions').select('*').eq('user_id', id).gte('created_at', cutoff).order('created_at')).map(M.toActivity);
    },
    async listChallengeEnrollments() {
      const id = await uid();
      return must(await supabase.from('challenge_enrollments').select('*').eq('user_id', id)).map((r: any) => ({ challengeId: r.challenge_id, startedAt: r.started_at }));
    },
    async joinChallenge(challengeId) {
      const id = await uid();
      must(await supabase.from('challenge_enrollments').upsert({ user_id: id, challenge_id: challengeId, started_at: new Date().toISOString() }));
    },
    async leaveChallenge(challengeId) {
      const id = await uid();
      must(await supabase.from('challenge_enrollments').delete().eq('user_id', id).eq('challenge_id', challengeId));
    },
  },

  content: {
    listResources: () =>
      withOfflineCache('resources', async () =>
        must(await supabase.from('resources').select('*').eq('status', 'published').order('updated_at', { ascending: false })).map(M.toResource),
      ),
    async getResource(id) {
      return withOfflineCache(`resource.${id}`, async () => M.toResource(must(await supabase.from('resources').select('*').eq('id', id).eq('status', 'published').single())));
    },
    async recordResourceView(id) {
      await supabase.rpc('record_resource_view', { p_id: id });
    },
    listExercises: () =>
      withOfflineCache('exercises', async () => must(await supabase.from('wellness_exercises').select('*').eq('status', 'published').order('title')).map(M.toExercise)),
    async getExercise(id) {
      return withOfflineCache(`exercise.${id}`, async () => M.toExercise(must(await supabase.from('wellness_exercises').select('*').eq('id', id).single())));
    },
    async listEmergencyContacts() {
      return must(await supabase.from('emergency_contacts').select('*').eq('active', true).order('sort_order')).map(M.toContact);
    },
    getSettings: () => withOfflineCache('settings', async () => M.toSettings(must(await supabase.from('admin_settings').select('*').single()))),
    listSupportServices: () =>
      withOfflineCache('supportServices', async () => must(await supabase.from('support_services').select('*').eq('active', true).order('sort_order')).map(M.toService)),
  },

  booking: {
    async listCounsellors() {
      return must(await supabase.from('profiles').select('id, full_name, title').eq('role', 'counsellor').eq('status', 'active').order('full_name')).map((r: any) => ({
        id: r.id,
        fullName: r.full_name,
        title: r.title ?? null,
      }));
    },
    async getSlots(counsellorId, fromDate, days) {
      return (must(await supabase.rpc('get_available_slots', { p_counsellor: counsellorId, p_from: fromDate, p_days: days })) as any[]).map(M.toSlot);
    },
    async book(input) {
      checkRateLimit('counsellingRequest');
      const row = must(
        await supabase.rpc('book_appointment', {
          p_counsellor: input.counsellorId,
          p_starts_at: input.startsAt,
          p_reason: input.reason,
          p_mode: input.mode,
          p_details: input.details,
        }),
      ) as any;
      return M.toAppointment(must(await supabase.from('appointments').select(APPT_SELECT).eq('id', row.id).single()));
    },
    async reschedule(appointmentId, startsAt) {
      must(await supabase.rpc('student_reschedule_appointment', { p_id: appointmentId, p_new_starts_at: startsAt }));
      return M.toAppointment(must(await supabase.from('appointments').select(APPT_SELECT).eq('id', appointmentId).single()));
    },
    async cancel(appointmentId) {
      must(await supabase.rpc('student_cancel_appointment', { p_id: appointmentId }));
    },
    async joinWaitlist({ counsellorId, preferredDate, reason }) {
      const row = must(await supabase.rpc('join_waitlist', { p_counsellor: counsellorId, p_preferred_date: preferredDate, p_reason: reason })) as any;
      return M.toWaitlist(row);
    },
    async listWaitlist() {
      const id = await uid();
      return must(
        await supabase.from('waitlist_entries').select('*, counsellor:profiles!waitlist_entries_counsellor_id_fkey(full_name)').eq('student_id', id).in('status', ['waiting', 'notified']).order('created_at'),
      ).map(M.toWaitlist);
    },
    async leaveWaitlist(id) {
      must(await supabase.rpc('leave_waitlist', { p_id: id }));
    },
  },

  peer: {
    async listPosts(topic) {
      return (must(await supabase.rpc('peer_list_posts', { p_topic: topic ?? null, p_limit: 40 })) as any[]).map(M.toPeerPost);
    },
    async getPost(id) {
      const r = must(await supabase.rpc('peer_get_post', { p_id: id })) as any;
      return { post: M.toPeerPost(r.post), comments: (r.comments ?? []).map(M.toPeerComment) };
    },
    async createPost(raw) {
      const input = validate(peerPostSchema, raw);
      const r = await invoke<any>('peer', { action: 'post', topic: input.topic, body: input.body });
      return { status: r.status, message: r.message, showCrisisSupport: !!r.showCrisisSupport };
    },
    async createComment(postId, body) {
      const text = validate(peerCommentSchema, body);
      const r = await invoke<any>('peer', { action: 'comment', postId, body: text });
      return { status: r.status, message: r.message, showCrisisSupport: !!r.showCrisisSupport };
    },
    async report(targetType, id, reason) {
      checkRateLimit('report');
      must(await supabase.rpc('peer_report', { p_target_type: targetType, p_target_id: id, p_reason: reason }));
    },
    async deleteOwn(targetType, id) {
      must(await supabase.rpc('peer_delete_own', { p_target_type: targetType, p_target_id: id }));
    },
    async moderationQueue() {
      return (must(await supabase.rpc('peer_moderation_queue')) as any[]).map(M.toModerationItem);
    },
    async moderate(targetType, id, action) {
      must(await supabase.rpc('peer_moderate', { p_target_type: targetType, p_target_id: id, p_action: action }));
    },
  },

  counselling: {
    async listMyRequests() {
      const id = await uid();
      return must(await supabase.from('counselling_requests').select(REQUEST_SELECT).eq('student_id', id).order('created_at', { ascending: false })).map(M.toRequest);
    },
    async getRequest(id) {
      return M.toRequest(must(await supabase.from('counselling_requests').select(REQUEST_SELECT).eq('id', id).single()));
    },
    async createRequest(raw) {
      const input = validate(counsellingRequestSchema, raw);
      checkRateLimit('counsellingRequest');
      const id = await uid();
      const row = must(
        await supabase
          .from('counselling_requests')
          .insert({
            student_id: id,
            reason: input.reason,
            preferred_date: input.preferredDate,
            preferred_time: input.preferredTime,
            preferred_mode: input.preferredMode,
            details: input.details,
            urgency: input.urgency,
          })
          .select(REQUEST_SELECT)
          .single(),
      );
      return M.toRequest(row);
    },
    async cancelRequest(id) {
      must(await supabase.rpc('cancel_counselling_request', { p_id: id }));
      return this.getRequest(id);
    },
    async listMyAppointments() {
      const id = await uid();
      return must(await supabase.from('appointments').select(APPT_SELECT).eq('student_id', id).order('starts_at')).map(M.toAppointment);
    },
  },

  notifications: {
    async list() {
      const id = await uid();
      return must(await supabase.from('notifications').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(50)).map(M.toNotification);
    },
    async markRead(id) {
      must(await supabase.from('notifications').update({ read: true }).eq('id', id));
    },
    async markAllRead() {
      const id = await uid();
      must(await supabase.from('notifications').update({ read: true }).eq('user_id', id).eq('read', false));
    },
    async registerPushToken(token, platform) {
      const id = await uid();
      must(await supabase.from('push_tokens').upsert({ token, user_id: id, platform, updated_at: new Date().toISOString() }));
    },
  },

  counsellor: {
    async dashboard() {
      const me = await uid();
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const [queue, mine, upcoming, tasks, completed] = await Promise.all([
        supabase.rpc('counsellor_queue'),
        supabase.from('counselling_requests').select(REQUEST_SELECT).eq('counsellor_id', me).order('updated_at', { ascending: false }).limit(50),
        supabase.from('appointments').select(APPT_SELECT).eq('counsellor_id', me).eq('status', 'scheduled').gte('starts_at', startOfDay().toISOString()).order('starts_at').limit(5),
        supabase.from('follow_up_tasks').select('*, student:profiles!follow_up_tasks_student_id_fkey(full_name)').eq('counsellor_id', me).eq('done', false).order('due_at'),
        supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('counsellor_id', me).eq('status', 'completed').gte('starts_at', monthStart.toISOString()),
      ]);
      const queueRows = must(queue) as any[];
      const mineRows = must(mine).map(M.toRequest);
      return {
        pendingRequests: queueRows.length,
        assignedStudents: new Set(mineRows.filter((r) => r.status === 'assigned' || r.status === 'scheduled').map((r) => r.studentId)).size,
        upcoming: must(upcoming).map(M.toAppointment),
        tasks: must(tasks).map(M.toTask),
        recentRequests: [...queueRows.map(M.toRequest), ...mineRows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
        completedThisMonth: completed.count ?? 0,
      };
    },
    async listRequests() {
      const me = await uid();
      const [queue, mine] = await Promise.all([
        supabase.rpc('counsellor_queue'),
        supabase.from('counselling_requests').select(REQUEST_SELECT).eq('counsellor_id', me).order('created_at', { ascending: false }),
      ]);
      const all: CounsellingRequest[] = [...(must(queue) as any[]).map(M.toRequest), ...must(mine).map(M.toRequest)];
      return all.sort((a, b) => (a.urgency === b.urgency ? b.createdAt.localeCompare(a.createdAt) : a.urgency === 'priority' ? -1 : 1));
    },
    async getRequest(id) {
      const own = await supabase.from('counselling_requests').select(REQUEST_SELECT).eq('id', id).maybeSingle();
      if (own.data) return M.toRequest(own.data);
      const queued = (must(await supabase.rpc('counsellor_queue')) as any[]).find((r) => r.id === id);
      if (queued) return M.toRequest(queued);
      throw new AppError('forbidden', 'This request is assigned to another counsellor.');
    },
    async acceptRequest(id) {
      must(await supabase.rpc('accept_counselling_request', { p_id: id }));
      return this.getRequest(id);
    },
    async updateRequestStatus(id, status) {
      must(await supabase.rpc('update_counselling_status', { p_id: id, p_status: status }));
      return this.getRequest(id);
    },
    async scheduleAppointment(raw) {
      const input = validate(scheduleAppointmentSchema, raw);
      const row = must(
        await supabase.rpc('schedule_appointment', {
          p_request_id: input.requestId,
          p_starts_at: input.startsAt,
          p_duration_min: input.durationMin,
          p_mode: input.mode,
          p_location: input.location,
        }),
      ) as any;
      return M.toAppointment(must(await supabase.from('appointments').select(APPT_SELECT).eq('id', row.id).single()));
    },
    async listAppointments() {
      const me = await uid();
      return must(await supabase.from('appointments').select(APPT_SELECT).eq('counsellor_id', me).order('starts_at')).map(M.toAppointment);
    },
    async updateAppointmentStatus(id, status) {
      must(await supabase.rpc('update_appointment_status', { p_id: id, p_status: status }));
      return M.toAppointment(must(await supabase.from('appointments').select(APPT_SELECT).eq('id', id).single()));
    },
    async listStudents() {
      return (must(await supabase.rpc('counsellor_students')) as any[]).map(M.toStudentCase) as StudentCase[];
    },
    async getStudent(studentId) {
      return M.toStudentCase(must(await supabase.rpc('counsellor_student_case', { p_student: studentId })));
    },
    async listTasks() {
      const me = await uid();
      return must(
        await supabase.from('follow_up_tasks').select('*, student:profiles!follow_up_tasks_student_id_fkey(full_name)').eq('counsellor_id', me).order('done').order('due_at'),
      ).map(M.toTask);
    },
    async addTask({ studentId, title, dueAt }) {
      const me = await uid();
      const clean = title.trim().slice(0, 120);
      if (clean.length < 3) throw new AppError('validation', 'Add a short task description.');
      return M.toTask(
        must(
          await supabase
            .from('follow_up_tasks')
            .insert({ counsellor_id: me, student_id: studentId, title: clean, due_at: dueAt })
            .select('*, student:profiles!follow_up_tasks_student_id_fkey(full_name)')
            .single(),
        ),
      );
    },
    async toggleTask(id) {
      const cur = must(await supabase.from('follow_up_tasks').select('done').eq('id', id).single());
      return M.toTask(
        must(await supabase.from('follow_up_tasks').update({ done: !cur.done }).eq('id', id).select('*, student:profiles!follow_up_tasks_student_id_fkey(full_name)').single()),
      );
    },
    async getAvailability() {
      const me = await uid();
      return must(await supabase.from('counsellor_availability').select('*').eq('counsellor_id', me).order('weekday')).map((r: any) => ({
        weekday: r.weekday,
        start: String(r.start_time).slice(0, 5),
        end: String(r.end_time).slice(0, 5),
      }));
    },
    async setAvailability(slots) {
      const input = validate(availabilitySchema, slots);
      const me = await uid();
      must(await supabase.from('counsellor_availability').delete().eq('counsellor_id', me));
      if (input.length) {
        must(await supabase.from('counsellor_availability').insert(input.map((s) => ({ counsellor_id: me, weekday: s.weekday, start_time: s.start, end_time: s.end }))));
      }
      return this.getAvailability();
    },
    async listBlocks() {
      const me = await uid();
      return must(await supabase.from('availability_blocks').select('*').eq('counsellor_id', me).gte('ends_at', new Date().toISOString()).order('starts_at')).map(M.toBlock);
    },
    async addBlock(raw) {
      const input = validate(blockSchema, raw);
      return M.toBlock(must(await supabase.rpc('add_availability_block', { p_starts_at: input.startsAt, p_ends_at: input.endsAt, p_reason: input.reason })));
    },
    async removeBlock(id) {
      must(await supabase.from('availability_blocks').delete().eq('id', id));
    },
    async stats() {
      return must(await supabase.rpc('counsellor_stats')) as any;
    },
  },

  admin: {
    async stats() {
      return must(await supabase.rpc('admin_stats')) as any;
    },
    async listUsers(role) {
      let q = supabase.from('profiles').select('*').order('full_name');
      if (role) q = q.eq('role', role);
      return must(await q).map(M.toProfile);
    },
    async getUser(id) {
      return loadProfile(id);
    },
    async setUserStatus(id, status) {
      return M.toProfile(must(await supabase.from('profiles').update({ status }).eq('id', id).select('*').single()));
    },
    async setUserRole(id, role) {
      return M.toProfile(must(await supabase.from('profiles').update({ role }).eq('id', id).select('*').single()));
    },
    async listRequests() {
      return (must(await supabase.rpc('admin_list_requests')) as any[]).map((r) => ({ ...M.toRequest(r), details: null }));
    },
    async listCounsellors() {
      return must(await supabase.from('profiles').select('*').eq('role', 'counsellor').eq('status', 'active').order('full_name')).map(M.toProfile);
    },
    async assignRequest(requestId, counsellorId) {
      must(await supabase.rpc('admin_assign_request', { p_request_id: requestId, p_counsellor_id: counsellorId }));
      const updated = (await this.listRequests()).find((r) => r.id === requestId);
      if (!updated) throw new AppError('not_found', 'That request could not be found.');
      return updated;
    },
    async listAppointments() {
      return must(await supabase.from('appointments').select(APPT_SELECT).order('starts_at', { ascending: false }).limit(200)).map(M.toAppointment);
    },
    async listResources() {
      return must(await supabase.from('resources').select('*').order('updated_at', { ascending: false })).map(M.toResource);
    },
    async saveResource(raw, id) {
      const input = validate(resourceSchema, raw);
      checkRateLimit('write');
      const row = {
        title: input.title,
        category: input.category,
        summary: input.summary,
        body: input.body,
        recommended_actions: input.recommendedActions,
        related_ids: input.relatedIds,
        read_minutes: input.readMinutes,
        status: input.status,
      };
      if (id) return M.toResource(must(await supabase.from('resources').update(row).eq('id', id).select('*').single()));
      return M.toResource(must(await supabase.from('resources').insert({ ...row, id: uuid(), created_by: await uid() }).select('*').single()));
    },
    async deleteResource(id) {
      const referencing = must(await supabase.from('resources').select('id, related_ids').contains('related_ids', [id]));
      for (const r of referencing as any[]) {
        must(await supabase.from('resources').update({ related_ids: (r.related_ids as string[]).filter((x) => x !== id) }).eq('id', r.id));
      }
      must(await supabase.from('resources').delete().eq('id', id));
    },
    async listExercises() {
      return must(await supabase.from('wellness_exercises').select('*').order('title')).map(M.toExercise);
    },
    async setExerciseStatus(id, status) {
      return M.toExercise(must(await supabase.from('wellness_exercises').update({ status }).eq('id', id).select('*').single()));
    },
    async listEmergencyContacts() {
      return must(await supabase.from('emergency_contacts').select('*').order('sort_order')).map(M.toContact);
    },
    async saveEmergencyContact(raw, id) {
      const input = validate(emergencyContactSchema, raw);
      const row = {
        kind: input.kind,
        label: input.label,
        description: input.description,
        phone: input.phone,
        availability: input.availability,
        sort_order: input.sortOrder,
        active: input.active,
      };
      if (id) return M.toContact(must(await supabase.from('emergency_contacts').update(row).eq('id', id).select('*').single()));
      return M.toContact(must(await supabase.from('emergency_contacts').insert(row).select('*').single()));
    },
    async deleteEmergencyContact(id) {
      const all = await this.listEmergencyContacts();
      if (all.filter((c) => c.active && c.id !== id).length === 0) throw new AppError('conflict', 'At least one active emergency contact must remain.');
      must(await supabase.from('emergency_contacts').delete().eq('id', id));
    },
    async getSettings() {
      return M.toSettings(must(await supabase.from('admin_settings').select('*').single()));
    },
    async updateSettings(raw) {
      const s = validate(adminSettingsSchema, raw);
      const row = must(
        await supabase
          .from('admin_settings')
          .update({
            ai_enabled: s.aiEnabled,
            ai_model: s.aiModel,
            ai_disclaimer: s.aiDisclaimer,
            max_messages_per_hour: s.maxMessagesPerHour,
            university_support_email: s.universitySupportEmail,
            university_support_phone: s.universitySupportPhone,
            counselling_office_location: s.counsellingOfficeLocation,
            privacy_contact_email: s.privacyContactEmail,
            notifications_enabled: s.notificationsEnabled,
            default_checkin_reminder_time: s.defaultCheckinReminderTime,
            data_retention_days: s.dataRetentionDays,
            crisis_message_en: s.crisisMessageEn,
            crisis_message_so: s.crisisMessageSo,
            booking_slot_minutes: s.bookingSlotMinutes,
            max_active_bookings_per_student: s.maxActiveBookingsPerStudent,
            updated_by: await uid(),
          })
          .eq('id', true)
          .select('*')
          .single(),
      );
      return M.toSettings(row);
    },
    async auditLog() {
      return must(await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)).map(M.toAudit);
    },
    async listSupportServices() {
      return must(await supabase.from('support_services').select('*').order('sort_order')).map(M.toService);
    },
    async saveSupportService(raw, id) {
      const v = validate(supportServiceSchema, raw);
      const row = { name: v.name, category: v.category, description: v.description, phone: v.phone, email: v.email, location: v.location, hours: v.hours, sort_order: v.sortOrder, active: v.active };
      if (id) return M.toService(must(await supabase.from('support_services').update(row).eq('id', id).select('*').single()));
      return M.toService(must(await supabase.from('support_services').insert(row).select('*').single()));
    },
    async deleteSupportService(id) {
      must(await supabase.from('support_services').delete().eq('id', id));
    },
  },
};
