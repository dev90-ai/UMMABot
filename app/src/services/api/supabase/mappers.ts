/* eslint-disable @typescript-eslint/no-explicit-any */
import { DEFAULT_PREFERENCES, mergePreferences } from '@/data/defaults';
import type {
  AdminSettings,
  Appointment,
  AppNotification,
  AuditLogEntry,
  ChatMessage,
  ChatSession,
  CounsellingRequest,
  EmergencyContact,
  Exercise,
  FollowUpTask,
  JournalEntry,
  MoodEntry,
  Profile,
  Resource,
  StudentCase,
  WellnessCheckin,
  ActivityCompletion,
  AvailabilityBlock,
  BookableSlot,
  Exam,
  Goal,
  ModerationItem,
  PeerComment,
  PeerPost,
  SupportService,
  WaitlistEntry,
} from '@/types/domain';

/** Row (snake_case) → domain (camelCase) mappers. */

type Row = Record<string, any>;

export const toProfile = (r: Row): Profile => ({
  id: r.id,
  role: r.role,
  fullName: r.full_name,
  email: r.email,
  studentId: r.student_id ?? null,
  faculty: r.faculty ?? null,
  programme: r.programme ?? null,
  yearOfStudy: r.year_of_study ?? null,
  phone: r.phone ?? null,
  title: r.title ?? null,
  status: r.status,
  createdAt: r.created_at,
  lastActiveAt: r.last_active_at ?? null,
  consentAcceptedAt: r.consent_accepted_at ?? null,
  onboardingCompleted: r.onboarding_completed ?? true,
  preferences: mergePreferences(DEFAULT_PREFERENCES, r.preferences ?? {}),
  isDemo: !!r.is_demo,
});

export const toSession = (r: Row): ChatSession => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  topic: r.topic ?? null,
  lastMessagePreview: r.last_message_preview ?? null,
  highestRiskLevel: (r.highest_risk_level ?? 1) as ChatSession['highestRiskLevel'],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const toMessage = (r: Row): ChatMessage => ({
  id: r.id,
  sessionId: r.session_id,
  role: r.role,
  content: r.content,
  riskLevel: r.risk_level ?? null,
  reported: !!r.reported,
  resourceIds: r.resource_ids ?? [],
  language: r.language ?? null,
  fromVoice: !!r.from_voice,
  createdAt: r.created_at,
});

export const toMood = (r: Row): MoodEntry => ({
  id: r.id,
  userId: r.user_id,
  mood: r.mood,
  stress: r.stress ?? null,
  sleepQuality: r.sleep_quality ?? null,
  note: r.note ?? null,
  createdAt: r.created_at,
});

export const toCheckin = (r: Row): WellnessCheckin => ({
  id: r.id,
  userId: r.user_id,
  type: r.type,
  answers: r.answers ?? {},
  score: r.score,
  band: r.band,
  createdAt: r.created_at,
});

export const toJournal = (r: Row): JournalEntry => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  body: r.body,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const toResource = (r: Row): Resource => ({
  id: r.id,
  category: r.category,
  title: r.title,
  summary: r.summary,
  body: r.body,
  recommendedActions: r.recommended_actions ?? [],
  relatedIds: r.related_ids ?? [],
  readMinutes: r.read_minutes,
  status: r.status,
  views: r.views ?? 0,
  updatedAt: r.updated_at,
  isDemo: !!r.is_demo,
});

export const toExercise = (r: Row): Exercise => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  summary: r.summary,
  durationMin: r.duration_min,
  steps: r.steps ?? [],
  pattern: r.pattern ?? undefined,
  status: r.status,
  isDemo: !!r.is_demo,
});

/** Embedded profile joins: `student:profiles!..(full_name,email)`, `counsellor:profiles!..(full_name)`. */
export const toRequest = (r: Row): CounsellingRequest => ({
  id: r.id,
  studentId: r.student_id,
  studentName: r.student_name ?? r.student?.full_name ?? 'Student',
  studentEmail: r.student_email ?? r.student?.email ?? '',
  reason: r.reason,
  preferredDate: r.preferred_date,
  preferredTime: r.preferred_time,
  preferredMode: r.preferred_mode,
  details: r.details ?? null,
  urgency: r.urgency,
  status: r.status,
  counsellorId: r.counsellor_id ?? null,
  counsellorName: r.counsellor_name ?? r.counsellor?.full_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  isDemo: !!r.is_demo,
});

export const toAppointment = (r: Row): Appointment => ({
  id: r.id,
  requestId: r.request_id,
  studentId: r.student_id,
  studentName: r.student?.full_name ?? 'Student',
  counsellorId: r.counsellor_id,
  counsellorName: r.counsellor?.full_name ?? 'Counsellor',
  startsAt: r.starts_at,
  durationMin: r.duration_min,
  mode: r.mode,
  location: r.location,
  status: r.status,
  reference: r.reference ?? '',
  createdAt: r.created_at,
  isDemo: !!r.is_demo,
});

export const toTask = (r: Row): FollowUpTask => ({
  id: r.id,
  counsellorId: r.counsellor_id,
  studentId: r.student_id,
  studentName: r.student?.full_name ?? 'Student',
  title: r.title,
  dueAt: r.due_at,
  done: !!r.done,
});

export const toNotification = (r: Row): AppNotification => ({
  id: r.id,
  userId: r.user_id,
  kind: r.kind,
  title: r.title,
  body: r.body,
  read: !!r.read,
  createdAt: r.created_at,
});

export const toContact = (r: Row): EmergencyContact => ({
  id: r.id,
  kind: r.kind,
  label: r.label,
  description: r.description ?? '',
  phone: r.phone,
  availability: r.availability ?? '',
  sortOrder: r.sort_order,
  active: !!r.active,
});

export const toSettings = (r: Row): AdminSettings => ({
  aiEnabled: r.ai_enabled,
  aiModel: r.ai_model,
  aiDisclaimer: r.ai_disclaimer,
  maxMessagesPerHour: r.max_messages_per_hour,
  universitySupportEmail: r.university_support_email,
  universitySupportPhone: r.university_support_phone,
  counsellingOfficeLocation: r.counselling_office_location,
  privacyContactEmail: r.privacy_contact_email,
  appVersion: r.app_version,
  notificationsEnabled: r.notifications_enabled,
  defaultCheckinReminderTime: r.default_checkin_reminder_time,
  dataRetentionDays: r.data_retention_days,
  crisisMessageEn: r.crisis_message_en ?? '',
  crisisMessageSo: r.crisis_message_so ?? '',
  bookingSlotMinutes: r.booking_slot_minutes ?? 60,
  maxActiveBookingsPerStudent: r.max_active_bookings_per_student ?? 2,
  updatedAt: r.updated_at,
});

export const toAudit = (r: Row): AuditLogEntry => ({
  id: String(r.id),
  actorId: r.actor_id ?? '',
  actorName: r.actor_name,
  action: r.action,
  target: r.target,
  createdAt: r.created_at,
});

export const toStudentCase = (r: Row): StudentCase => ({
  studentId: r.student_id,
  studentName: r.student_name,
  studentEmail: r.student_email,
  studentNumber: r.student_number ?? null,
  programme: r.programme ?? null,
  openRequests: Number(r.open_requests ?? 0),
  lastAppointmentAt: r.last_appointment_at ?? null,
  nextAppointmentAt: r.next_appointment_at ?? null,
  sharedCheckins: (r.shared_checkins ?? []).map(toCheckin),
});

export const toSlot = (r: Row): BookableSlot => ({
  counsellorId: r.counsellor_id,
  counsellorName: r.counsellor_name,
  startsAt: new Date(r.starts_at).toISOString(),
  endsAt: new Date(r.ends_at).toISOString(),
});

export const toBlock = (r: Row): AvailabilityBlock => ({
  id: r.id,
  counsellorId: r.counsellor_id,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  reason: r.reason ?? null,
});

export const toWaitlist = (r: Row): WaitlistEntry => ({
  id: r.id,
  studentId: r.student_id,
  counsellorId: r.counsellor_id ?? null,
  counsellorName: r.counsellor?.full_name ?? null,
  preferredDate: r.preferred_date ?? null,
  reason: r.reason,
  status: r.status,
  createdAt: r.created_at,
  notifiedAt: r.notified_at ?? null,
});

export const toExam = (r: Row): Exam => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  examAt: r.exam_at,
  location: r.location ?? null,
  createdAt: r.created_at,
});

export const toGoal = (r: Row): Goal => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  targetPerWeek: r.target_per_week,
  createdAt: r.created_at,
  archived: !!r.archived,
});

export const toActivity = (r: Row): ActivityCompletion => ({
  id: r.id,
  userId: r.user_id,
  kind: r.kind,
  refId: r.ref_id ?? null,
  durationMin: r.duration_min ?? 0,
  createdAt: r.created_at,
});

export const toPeerPost = (r: Row): PeerPost => ({
  id: r.id,
  alias: r.alias,
  topic: r.topic,
  body: r.body,
  status: r.status,
  commentCount: r.comment_count ?? 0,
  isMine: !!r.is_mine,
  createdAt: r.created_at,
});

export const toPeerComment = (r: Row): PeerComment => ({
  id: r.id,
  postId: r.post_id,
  alias: r.alias,
  body: r.body,
  status: r.status,
  isMine: !!r.is_mine,
  createdAt: r.created_at,
});

export const toModerationItem = (r: Row): ModerationItem => ({
  targetType: r.target_type,
  id: r.id,
  alias: r.alias,
  body: r.body,
  status: r.status,
  riskLevel: r.risk_level,
  flags: r.flags ?? [],
  reportCount: r.report_count ?? 0,
  reportReasons: r.report_reasons ?? [],
  createdAt: r.created_at,
});

export const toService = (r: Row): SupportService => ({
  id: r.id,
  name: r.name,
  category: r.category,
  description: r.description ?? '',
  phone: r.phone ?? null,
  email: r.email ?? null,
  location: r.location ?? null,
  hours: r.hours ?? null,
  sortOrder: r.sort_order ?? 10,
  active: !!r.active,
});
