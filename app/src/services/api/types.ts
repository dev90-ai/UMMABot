import type {
  CounsellingRequestInput,
  EmergencyContactInput,
  MoodEntryInput,
  ProfileUpdateInput,
  RegisterInput,
  ResourceInput,
  ScheduleAppointmentInput,
  AdminSettingsInput,
} from '@/lib/validation';
import type {
  AdminSettings,
  AdminStats,
  Appointment,
  AppNotification,
  AuditLogEntry,
  AvailabilitySlot,
  ChatMessage,
  ChatReply,
  ChatSession,
  CheckinType,
  CounsellingRequest,
  CounsellingStatus,
  EmergencyContact,
  Exercise,
  FollowUpTask,
  JournalEntry,
  MoodEntry,
  Preferences,
  Profile,
  Resource,
  Role,
  StudentCase,
  WellnessCheckin,
  AccountStatus,
  ActivityCompletion,
  ActivityKind,
  AvailabilityBlock,
  BookableSlot,
  ChallengeEnrollment,
  CounsellingReason,
  CounsellorStats,
  CounsellorSummary,
  Exam,
  Goal,
  GoalCheckin,
  ModerationItem,
  PeerComment,
  PeerPost,
  PeerSubmitResult,
  PeerTopic,
  SessionMode,
  SupportService,
  WaitlistEntry,
} from '@/types/domain';

export interface VoiceInput {
  base64: string;
  mimeType: string;
}

export interface BookingInput {
  counsellorId: string;
  startsAt: string;
  reason: CounsellingReason;
  mode: SessionMode;
  details: string | null;
}

export interface CounsellorDashboard {
  pendingRequests: number;
  assignedStudents: number;
  upcoming: Appointment[];
  tasks: FollowUpTask[];
  recentRequests: CounsellingRequest[];
  completedThisMonth: number;
}

export interface DeepPartialPreferences {
  notifications?: Partial<Preferences['notifications']>;
  ai?: Partial<Preferences['ai']>;
  privacy?: Partial<Preferences['privacy']>;
  conversation?: Partial<Preferences['conversation']>;
}

/**
 * The single contract for all data access. Screens depend only on this
 * interface; `mock` and `supabase` implementations are swapped with the
 * EXPO_PUBLIC_API_MODE environment variable.
 */
export interface UmmaApi {
  readonly mode: 'mock' | 'supabase';

  auth: {
    restore(): Promise<Profile | null>;
    signIn(email: string, password: string): Promise<Profile>;
    signUp(input: RegisterInput): Promise<{ profile: Profile | null; needsEmailConfirmation: boolean }>;
    sendPasswordReset(email: string): Promise<void>;
    /** Completes a reset from the emailed deep link (ummabot://reset-password#access_token=…). */
    completePasswordReset(url: string, newPassword: string): Promise<void>;
    changePassword(currentPassword: string, newPassword: string): Promise<void>;
    signOut(): Promise<void>;
  };

  profile: {
    get(): Promise<Profile>;
    update(input: ProfileUpdateInput): Promise<Profile>;
    updatePreferences(patch: DeepPartialPreferences): Promise<Profile>;
    completeOnboarding(): Promise<Profile>;
    exportMyData(): Promise<string>;
  };

  chat: {
    listSessions(): Promise<ChatSession[]>;
    getMessages(sessionId: string): Promise<ChatMessage[]>;
    /** Text or voice message. Voice is transcribed on the server and never stored. */
    send(input: { sessionId: string | null; content: string; topic?: string | null; audio?: VoiceInput }): Promise<ChatReply>;
    renameSession(sessionId: string, title: string): Promise<ChatSession>;
    deleteSession(sessionId: string): Promise<void>;
    clearSession(sessionId: string): Promise<void>;
    deleteAllSessions(): Promise<void>;
    reportMessage(messageId: string, reason: string): Promise<void>;
  };

  wellness: {
    listMoods(days: number): Promise<MoodEntry[]>;
    logMood(input: MoodEntryInput): Promise<MoodEntry>;
    listCheckins(): Promise<WellnessCheckin[]>;
    submitCheckin(type: CheckinType, answers: Record<string, number>): Promise<WellnessCheckin>;
    listJournal(): Promise<JournalEntry[]>;
    saveJournal(input: { id?: string; title: string; body: string }): Promise<JournalEntry>;
    deleteJournal(id: string): Promise<void>;
    listExams(): Promise<Exam[]>;
    saveExam(input: { id?: string; title: string; examAt: string; location: string | null }): Promise<Exam>;
    deleteExam(id: string): Promise<void>;
    listGoals(): Promise<Goal[]>;
    saveGoal(input: { id?: string; title: string; targetPerWeek: number }): Promise<Goal>;
    archiveGoal(id: string): Promise<void>;
    listGoalCheckins(days: number): Promise<GoalCheckin[]>;
    toggleGoalDay(goalId: string, day: string): Promise<boolean>;
    logActivity(input: { kind: ActivityKind; refId: string | null; durationMin: number }): Promise<void>;
    listActivities(days: number): Promise<ActivityCompletion[]>;
    listChallengeEnrollments(): Promise<ChallengeEnrollment[]>;
    joinChallenge(challengeId: string): Promise<void>;
    leaveChallenge(challengeId: string): Promise<void>;
  };

  content: {
    listResources(): Promise<Resource[]>;
    getResource(id: string): Promise<Resource>;
    recordResourceView(id: string): Promise<void>;
    listExercises(): Promise<Exercise[]>;
    getExercise(id: string): Promise<Exercise>;
    listEmergencyContacts(): Promise<EmergencyContact[]>;
    getSettings(): Promise<AdminSettings>;
    listSupportServices(): Promise<SupportService[]>;
  };

  booking: {
    listCounsellors(): Promise<CounsellorSummary[]>;
    /** Real free slots (counsellor availability minus bookings and blocks). null = any counsellor. */
    getSlots(counsellorId: string | null, fromDate: string, days: number): Promise<BookableSlot[]>;
    book(input: BookingInput): Promise<Appointment>;
    reschedule(appointmentId: string, startsAt: string): Promise<Appointment>;
    cancel(appointmentId: string): Promise<void>;
    joinWaitlist(input: { counsellorId: string | null; preferredDate: string | null; reason: CounsellingReason }): Promise<WaitlistEntry>;
    listWaitlist(): Promise<WaitlistEntry[]>;
    leaveWaitlist(id: string): Promise<void>;
  };

  peer: {
    listPosts(topic?: PeerTopic | null): Promise<PeerPost[]>;
    getPost(id: string): Promise<{ post: PeerPost; comments: PeerComment[] }>;
    createPost(input: { topic: PeerTopic; body: string }): Promise<PeerSubmitResult>;
    createComment(postId: string, body: string): Promise<PeerSubmitResult>;
    report(targetType: 'post' | 'comment', id: string, reason: string): Promise<void>;
    deleteOwn(targetType: 'post' | 'comment', id: string): Promise<void>;
    /** Counsellors and administrators only. */
    moderationQueue(): Promise<ModerationItem[]>;
    moderate(targetType: 'post' | 'comment', id: string, action: 'approve' | 'remove'): Promise<void>;
  };

  counselling: {
    listMyRequests(): Promise<CounsellingRequest[]>;
    getRequest(id: string): Promise<CounsellingRequest>;
    createRequest(input: CounsellingRequestInput): Promise<CounsellingRequest>;
    cancelRequest(id: string): Promise<CounsellingRequest>;
    listMyAppointments(): Promise<Appointment[]>;
  };

  notifications: {
    list(): Promise<AppNotification[]>;
    markRead(id: string): Promise<void>;
    markAllRead(): Promise<void>;
    registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>;
  };

  counsellor: {
    dashboard(): Promise<CounsellorDashboard>;
    listRequests(): Promise<CounsellingRequest[]>;
    getRequest(id: string): Promise<CounsellingRequest>;
    acceptRequest(id: string): Promise<CounsellingRequest>;
    updateRequestStatus(id: string, status: CounsellingStatus): Promise<CounsellingRequest>;
    scheduleAppointment(input: ScheduleAppointmentInput): Promise<Appointment>;
    listAppointments(): Promise<Appointment[]>;
    updateAppointmentStatus(id: string, status: Appointment['status']): Promise<Appointment>;
    listStudents(): Promise<StudentCase[]>;
    getStudent(studentId: string): Promise<StudentCase>;
    listTasks(): Promise<FollowUpTask[]>;
    addTask(input: { studentId: string; title: string; dueAt: string }): Promise<FollowUpTask>;
    toggleTask(id: string): Promise<FollowUpTask>;
    getAvailability(): Promise<AvailabilitySlot[]>;
    setAvailability(slots: AvailabilitySlot[]): Promise<AvailabilitySlot[]>;
    listBlocks(): Promise<AvailabilityBlock[]>;
    addBlock(input: { startsAt: string; endsAt: string; reason: string | null }): Promise<AvailabilityBlock>;
    removeBlock(id: string): Promise<void>;
    stats(): Promise<CounsellorStats>;
  };

  admin: {
    stats(): Promise<AdminStats>;
    listUsers(role?: Role): Promise<Profile[]>;
    getUser(id: string): Promise<Profile>;
    setUserStatus(id: string, status: AccountStatus): Promise<Profile>;
    setUserRole(id: string, role: Role): Promise<Profile>;
    listRequests(): Promise<CounsellingRequest[]>;
    listCounsellors(): Promise<Profile[]>;
    assignRequest(requestId: string, counsellorId: string): Promise<CounsellingRequest>;
    listAppointments(): Promise<Appointment[]>;
    listResources(): Promise<Resource[]>;
    saveResource(input: ResourceInput, id?: string): Promise<Resource>;
    deleteResource(id: string): Promise<void>;
    listExercises(): Promise<Exercise[]>;
    setExerciseStatus(id: string, status: Exercise['status']): Promise<Exercise>;
    listEmergencyContacts(): Promise<EmergencyContact[]>;
    saveEmergencyContact(input: EmergencyContactInput, id?: string): Promise<EmergencyContact>;
    deleteEmergencyContact(id: string): Promise<void>;
    getSettings(): Promise<AdminSettings>;
    updateSettings(input: AdminSettingsInput): Promise<AdminSettings>;
    auditLog(): Promise<AuditLogEntry[]>;
    listSupportServices(): Promise<SupportService[]>;
    saveSupportService(input: Omit<SupportService, 'id'>, id?: string): Promise<SupportService>;
    deleteSupportService(id: string): Promise<void>;
  };
}
