/**
 * Domain model shared by the mock API and the Supabase API.
 * Field names are camelCase here; the Supabase adapter maps them to the
 * snake_case database columns.
 */

export type Role = 'student' | 'counsellor' | 'admin';
export type AccountStatus = 'active' | 'deactivated';

export interface NotificationPreferences {
  appointmentReminders: boolean;
  checkinReminders: boolean;
  checkinReminderTime: string; // "HH:MM" 24h
  counsellingUpdates: boolean;
  /** Daily wellness-activity reminder. */
  recommendations: boolean;
  wellnessReminderTime: string; // "HH:MM"
  examReminders: boolean;
  studyBreakReminders: boolean;
  universityUpdates: boolean;
}

export interface AiPreferences {
  tone: 'balanced' | 'gentle' | 'direct';
  responseLength: 'concise' | 'detailed';
  usePersonalization: boolean;
  /** Conversation language: auto-detect, English or Somali (the interface stays in English). */
  language: 'auto' | 'en' | 'so';
  /** Read UMMABot's replies aloud automatically. */
  autoReadAloud: boolean;
}

export interface PrivacyPreferences {
  saveChatHistory: boolean;
  shareCheckinSummaryWithCounsellor: boolean;
  anonymousAnalytics: boolean;
}

export interface ConversationPreferences {
  autoDeleteDays: 0 | 30 | 90; // 0 = keep until deleted
  showSuggestedTopics: boolean;
}

export interface Preferences {
  notifications: NotificationPreferences;
  ai: AiPreferences;
  privacy: PrivacyPreferences;
  conversation: ConversationPreferences;
}

export interface Profile {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  studentId: string | null;
  faculty: string | null;
  programme: string | null;
  yearOfStudy: number | null;
  phone: string | null;
  title: string | null; // counsellor title e.g. "Senior Counsellor"
  status: AccountStatus;
  createdAt: string;
  lastActiveAt: string | null;
  consentAcceptedAt: string | null;
  onboardingCompleted: boolean;
  preferences: Preferences;
  isDemo: boolean;
}

/* ---------- Mood & wellbeing ---------- */

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string;
  userId: string;
  mood: MoodLevel;
  stress: 1 | 2 | 3 | 4 | 5 | null; // 1 low … 5 high
  sleepQuality: 1 | 2 | 3 | 4 | 5 | null; // 1 poor … 5 good
  note: string | null;
  createdAt: string;
}

export type CheckinType = 'general' | 'academic' | 'anxiety' | 'sleep' | 'social' | 'balance';

export interface CheckinOption {
  label: string;
  value: number; // 0..3, higher = more difficulty
}

export interface CheckinQuestion {
  id: string;
  text: string;
  options: CheckinOption[];
}

export interface CheckinDefinition {
  type: CheckinType;
  title: string;
  description: string;
  durationMin: number;
  icon: string;
  questions: CheckinQuestion[];
  recommendedExerciseIds: string[];
  recommendedResourceIds: string[];
}

export type CheckinBand = 'steady' | 'moderate' | 'attention';

export interface WellnessCheckin {
  id: string;
  userId: string;
  type: CheckinType;
  answers: Record<string, number>;
  score: number; // 0..100, higher = more difficulty
  band: CheckinBand;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  userId: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/* ---------- Exercises & resources ---------- */

export type ExerciseKind = 'breathing' | 'grounding' | 'mindfulness' | 'study' | 'sleep' | 'journaling';

export interface Exercise {
  id: string;
  kind: ExerciseKind;
  title: string;
  summary: string;
  durationMin: number;
  steps: string[];
  /** Breathing pattern in seconds: inhale, hold, exhale, rest. */
  pattern?: [number, number, number, number];
  status: 'draft' | 'published';
  isDemo: boolean;
}

export type ResourceCategory =
  | 'mental_health'
  | 'academic_stress'
  | 'anxiety'
  | 'sleep'
  | 'relationships'
  | 'emotional_wellbeing'
  | 'study_life_balance'
  | 'self_care'
  | 'counselling'
  | 'emergency_support';

export interface Resource {
  id: string;
  category: ResourceCategory;
  title: string;
  summary: string;
  body: string; // paragraphs separated by blank lines
  recommendedActions: string[];
  relatedIds: string[];
  readMinutes: number;
  status: 'draft' | 'published';
  views: number;
  updatedAt: string;
  isDemo: boolean;
}

/* ---------- AI chat ---------- */

export type RiskLevel = 1 | 2 | 3;

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  topic: string | null;
  lastMessagePreview: string | null;
  highestRiskLevel: RiskLevel;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  riskLevel: RiskLevel | null;
  reported: boolean;
  /** In-app resources UMMABot suggested with this reply. */
  resourceIds: string[];
  /** 'en' | 'so' — language of the message, when known. */
  language: string | null;
  /** True when the student's message was spoken (transcribed from voice). */
  fromVoice: boolean;
  createdAt: string;
}

export interface ChatReply {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  riskLevel: RiskLevel;
  session: ChatSession;
}

/* ---------- Counselling ---------- */

export type CounsellingReason =
  | 'academic_stress'
  | 'anxiety'
  | 'personal_concern'
  | 'relationship_concern'
  | 'emotional_wellbeing'
  | 'other';

export type CounsellingStatus = 'pending' | 'assigned' | 'scheduled' | 'completed' | 'cancelled';
export type PreferredTime = 'morning' | 'afternoon' | 'evening';
export type SessionMode = 'in_person' | 'video' | 'phone';

export interface CounsellingRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  reason: CounsellingReason;
  preferredDate: string; // YYYY-MM-DD
  preferredTime: PreferredTime;
  preferredMode: SessionMode;
  details: string | null;
  urgency: 'routine' | 'priority';
  status: CounsellingStatus;
  counsellorId: string | null;
  counsellorName: string | null;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

export interface Appointment {
  id: string;
  requestId: string;
  studentId: string;
  studentName: string;
  counsellorId: string;
  counsellorName: string;
  startsAt: string;
  durationMin: number;
  mode: SessionMode;
  location: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  /** Human-friendly booking reference shown to the student, e.g. UMB-7K3Q9X. */
  reference: string;
  createdAt: string;
  isDemo: boolean;
}

/* ---------- Self-service booking ---------- */

export interface CounsellorSummary {
  id: string;
  fullName: string;
  title: string | null;
}

export interface BookableSlot {
  counsellorId: string;
  counsellorName: string;
  startsAt: string;
  endsAt: string;
}

export interface AvailabilityBlock {
  id: string;
  counsellorId: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
}

export interface WaitlistEntry {
  id: string;
  studentId: string;
  counsellorId: string | null; // null = any counsellor
  counsellorName: string | null;
  preferredDate: string | null; // YYYY-MM-DD or null = earliest
  reason: CounsellingReason;
  status: 'waiting' | 'notified' | 'booked' | 'cancelled';
  createdAt: string;
  notifiedAt: string | null;
}

export interface CounsellorStats {
  sessionsByWeek: { label: string; value: number }[];
  reasons: { label: string; value: number }[];
  upcomingThisWeek: number;
  completedLast30: number;
  cancelledLast30: number;
  waitlistCount: number;
  /** Groups smaller than this are not broken down (privacy). */
  minimumGroupSize: number;
}

/* ---------- Exams, goals, activities, challenges ---------- */

export interface Exam {
  id: string;
  userId: string;
  title: string;
  examAt: string;
  location: string | null;
  createdAt: string;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  targetPerWeek: number; // 1..7 days per week
  createdAt: string;
  archived: boolean;
}

export interface GoalCheckin {
  goalId: string;
  day: string; // YYYY-MM-DD
}

export type ActivityKind = 'exercise' | 'focus' | 'journal' | 'checkin';

export interface ActivityCompletion {
  id: string;
  userId: string;
  kind: ActivityKind;
  refId: string | null;
  durationMin: number;
  createdAt: string;
}

export interface ChallengeEnrollment {
  challengeId: string;
  startedAt: string;
}

/* ---------- Anonymous peer support ---------- */

export type PeerTopic = 'academic' | 'anxiety' | 'relationships' | 'loneliness' | 'sleep' | 'general';
export type ModerationStatus = 'published' | 'pending_review' | 'removed';

export interface PeerPost {
  id: string;
  alias: string; // anonymous display name, e.g. "Calm Heron"
  topic: PeerTopic;
  body: string;
  status: ModerationStatus;
  commentCount: number;
  isMine: boolean;
  createdAt: string;
}

export interface PeerComment {
  id: string;
  postId: string;
  alias: string;
  body: string;
  status: ModerationStatus;
  isMine: boolean;
  createdAt: string;
}

export interface PeerSubmitResult {
  status: ModerationStatus;
  /** Shown to the author, e.g. that the post is awaiting review or support links. */
  message: string;
  /** True when the content suggested risk; the app then offers Immediate Support. */
  showCrisisSupport: boolean;
}

export interface ModerationItem {
  targetType: 'post' | 'comment';
  id: string;
  alias: string;
  body: string;
  status: ModerationStatus;
  riskLevel: RiskLevel;
  flags: string[];
  reportCount: number;
  reportReasons: string[];
  createdAt: string;
}

/* ---------- Support directory ---------- */

export interface SupportService {
  id: string;
  name: string;
  category: 'counselling' | 'health' | 'academic' | 'welfare' | 'spiritual' | 'safety' | 'other';
  description: string;
  phone: string | null;
  email: string | null;
  location: string | null;
  hours: string | null;
  sortOrder: number;
  active: boolean;
}

export interface FollowUpTask {
  id: string;
  counsellorId: string;
  studentId: string;
  studentName: string;
  title: string;
  dueAt: string;
  done: boolean;
}

export interface AvailabilitySlot {
  weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = Monday
  start: string; // HH:MM
  end: string;
}

/** Limited student view available to an authorised counsellor. */
export interface StudentCase {
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentNumber: string | null;
  programme: string | null;
  openRequests: number;
  lastAppointmentAt: string | null;
  nextAppointmentAt: string | null;
  sharedCheckins: WellnessCheckin[]; // only when the student consented
}

/* ---------- Notifications & settings ---------- */

export interface AppNotification {
  id: string;
  userId: string;
  kind: 'appointment' | 'counselling' | 'checkin' | 'recommendation' | 'system';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface EmergencyContact {
  id: string;
  kind: 'emergency' | 'counselling' | 'campus' | 'crisis_line';
  label: string;
  description: string;
  phone: string;
  availability: string;
  sortOrder: number;
  active: boolean;
}

export interface AdminSettings {
  aiEnabled: boolean;
  aiModel: string;
  aiDisclaimer: string;
  maxMessagesPerHour: number;
  universitySupportEmail: string;
  universitySupportPhone: string;
  counsellingOfficeLocation: string;
  privacyContactEmail: string;
  appVersion: string;
  notificationsEnabled: boolean;
  defaultCheckinReminderTime: string;
  dataRetentionDays: number;
  /** Admin-editable crisis replies (Somali must be professionally reviewed). */
  crisisMessageEn: string;
  crisisMessageSo: string;
  /** Booking rules. */
  bookingSlotMinutes: number;
  maxActiveBookingsPerStudent: number;
  updatedAt: string;
}

/* ---------- Admin ---------- */

export interface AdminStats {
  totalStudents: number;
  activeStudents: number; // active in last 30 days
  totalCounsellors: number;
  counsellingRequests: number;
  pendingRequests: number;
  completedSessions: number;
  wellnessCheckins: number;
  resourceViews: number;
  aiConversations: number;
  crisisEscalations: number; // aggregated count only
  weeklyCheckins: { label: string; value: number }[];
  requestsByReason: { label: string; value: number }[];
  moodDistribution: { label: string; value: number }[];
  topResources: { id: string; title: string; views: number }[];
  /** Aggregates below are suppressed when a group is smaller than this (k-anonymity). */
  minimumGroupSize: number;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  createdAt: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  userId: string;
}
