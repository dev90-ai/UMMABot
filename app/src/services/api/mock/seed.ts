import { DEFAULT_PREFERENCES, DEFAULT_SETTINGS, OFFLINE_EMERGENCY_CONTACTS } from '@/data/defaults';
import { SEED_EXERCISES } from '@/data/exercises';
import { SEED_RESOURCES } from '@/data/resources';
import { CHECKINS, scoreCheckin } from '@/data/checkins';
import { clone } from '@/lib/clone';
import { addDays, startOfDay, toLocalDateString } from '@/lib/dates';
import type {
  AdminSettings,
  Appointment,
  AppNotification,
  AuditLogEntry,
  AvailabilitySlot,
  ChatMessage,
  ChatSession,
  CounsellingReason,
  CounsellingRequest,
  EmergencyContact,
  Exercise,
  FollowUpTask,
  JournalEntry,
  MoodEntry,
  MoodLevel,
  Profile,
  Resource,
  Role,
  ActivityCompletion,
  AvailabilityBlock,
  ChallengeEnrollment,
  Exam,
  Goal,
  GoalCheckin,
  PeerComment,
  PeerPost,
  SupportService,
  WaitlistEntry,
  WellnessCheckin,
} from '@/types/domain';

/**
 * DEMO DATA ONLY.
 * Every person below is fictional. All records carry `isDemo: true` (or live
 * in this mock store, which is never sent to a server). The Supabase seed
 * (supabase/seed.sql) creates equivalent rows flagged `is_demo = true`, which
 * can be removed with `select public.purge_demo_data();`.
 */

export interface MockUser extends Profile {
  passwordHash: string;
}

export interface MockDb {
  version: number;
  users: MockUser[];
  moods: MoodEntry[];
  checkins: WellnessCheckin[];
  journal: JournalEntry[];
  chatSessions: ChatSession[];
  chatMessages: ChatMessage[];
  resources: Resource[];
  exercises: Exercise[];
  requests: CounsellingRequest[];
  appointments: Appointment[];
  tasks: FollowUpTask[];
  availability: Record<string, AvailabilitySlot[]>;
  notifications: AppNotification[];
  emergencyContacts: EmergencyContact[];
  settings: AdminSettings;
  audit: AuditLogEntry[];
  reports: { id: string; messageId: string; reason: string; createdAt: string }[];
  /** Aggregate-only safety log: no user id, no content. */
  safetyEvents: { level: 2 | 3; createdAt: string }[];
  blocks: AvailabilityBlock[];
  waitlist: WaitlistEntry[];
  exams: Exam[];
  goals: Goal[];
  goalCheckins: (GoalCheckin & { userId: string })[];
  activities: ActivityCompletion[];
  enrollments: (ChallengeEnrollment & { userId: string })[];
  /** Author ids are kept server-side only, mirroring the database. */
  peerPosts: (Omit<PeerPost, 'isMine'> & { authorId: string; riskLevel: 1 | 2 | 3; flags: string[] })[];
  peerComments: (Omit<PeerComment, 'isMine'> & { authorId: string; riskLevel: 1 | 2 | 3; flags: string[] })[];
  peerReports: { id: string; targetType: 'post' | 'comment'; targetId: string; reporterId: string; reason: string; status: 'open' | 'resolved'; createdAt: string }[];
  supportServices: SupportService[];
  pushTokens: { token: string; userId: string }[];
}

export const MOCK_DB_VERSION = 5;

export const DEMO_PASSWORD = 'UmmaDemo@2026';
export const DEMO_ACCOUNTS: { role: Role; email: string; label: string }[] = [
  { role: 'student', email: '53438@students.umma.ac.ke', label: 'Student' },
  { role: 'counsellor', email: 'demo.counsellor@umma.ac.ke', label: 'Counsellor' },
  { role: 'admin', email: 'demo.admin@umma.ac.ke', label: 'Administrator' },
];

let counter = 0;
const id = (prefix: string) => `${prefix}-demo-${(++counter).toString().padStart(4, '0')}`;

/** Deterministic pseudo-random so the demo looks the same on every device. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function at(daysFromToday: number, hour: number, minute = 0) {
  const d = addDays(startOfDay(), daysFromToday);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function profile(p: Partial<Profile> & Pick<Profile, 'id' | 'role' | 'fullName' | 'email'>, passwordHash: string): MockUser {
  return {
    studentId: null,
    faculty: null,
    programme: null,
    yearOfStudy: null,
    phone: null,
    title: null,
    status: 'active',
    createdAt: at(-120, 9),
    lastActiveAt: at(0, 8),
    consentAcceptedAt: at(-120, 9),
    onboardingCompleted: true,
    preferences: clone(DEFAULT_PREFERENCES),
    isDemo: true,
    passwordHash,
    ...p,
  };
}

export function buildSeed(passwordHash: string): MockDb {
  counter = 0;
  const rand = rng(42);

  const student = profile(
    {
      id: 'user-student-amina',
      role: 'student',
      fullName: 'Amina Hassan',
      email: DEMO_ACCOUNTS[0].email,
      studentId: 'BBIT/2024/53438',
      faculty: 'Faculty of Business and Economics',
      programme: 'Bachelor of Business Information Technology',
      yearOfStudy: 2,
      preferences: { ...clone(DEFAULT_PREFERENCES), privacy: { saveChatHistory: true, shareCheckinSummaryWithCounsellor: true, anonymousAnalytics: true } },
    },
    passwordHash,
  );
  const counsellor = profile(
    { id: 'user-counsellor-mariam', role: 'counsellor', fullName: 'Dr. Mariam Yusuf', email: DEMO_ACCOUNTS[1].email, title: 'Senior Counsellor', phone: '+254 700 000 010' },
    passwordHash,
  );
  const counsellor2 = profile(
    { id: 'user-counsellor-daniel', role: 'counsellor', fullName: 'Daniel Kiprop', email: 'daniel.kiprop@umma.ac.ke', title: 'Counsellor' },
    passwordHash,
  );
  const admin = profile({ id: 'user-admin', role: 'admin', fullName: 'System Administrator', email: DEMO_ACCOUNTS[2].email }, passwordHash);

  const otherStudents = [
    ['Brian Otieno', 'BCOM/2023/41207', 'Bachelor of Commerce', 3],
    ['Fatuma Ali', 'BED/2024/52391', 'Bachelor of Education (Arts)', 2],
    ['Kevin Mwangi', 'BBIT/2022/33815', 'Bachelor of Business Information Technology', 4],
    ['Halima Abdi', 'BSN/2025/60142', 'Bachelor of Science in Nursing', 1],
    ['Yusuf Omar', 'BSIS/2023/42776', 'Bachelor of Sharia and Islamic Studies', 3],
    ['Grace Wanjiru', 'BCOM/2024/51963', 'Bachelor of Commerce', 2],
  ].map(([name, sid, prog, year], i) =>
    profile(
      {
        id: `user-student-${i + 2}`,
        role: 'student',
        fullName: name as string,
        email: `${(sid as string).split('/').pop()}@students.umma.ac.ke`,
        studentId: sid as string,
        programme: prog as string,
        yearOfStudy: year as number,
        lastActiveAt: at(-Math.floor(rand() * 40), 10),
        status: i === 5 ? 'deactivated' : 'active',
        preferences: { ...clone(DEFAULT_PREFERENCES), privacy: { saveChatHistory: true, shareCheckinSummaryWithCounsellor: i % 2 === 0, anonymousAnalytics: true } },
      },
      passwordHash,
    ),
  );

  const students = [student, ...otherStudents];

  /* Moods: last 30 days for every student (sparse for others). */
  const moods: MoodEntry[] = [];
  const aminaPattern: MoodLevel[] = [3, 4, 4, 3, 2, 3, 4, 4, 5, 4, 3, 3, 2, 2, 3, 4, 4, 3, 4, 5, 4, 4, 3, 3, 4, 3, 2, 3, 4, 4];
  aminaPattern.forEach((mood, i) => {
    const day = -(aminaPattern.length - 1 - i);
    if (day === 0) return; // leave today empty so the check-in prompt shows
    moods.push({
      id: id('mood'),
      userId: student.id,
      mood,
      stress: (6 - mood + (i % 2)) > 5 ? 5 : ((6 - mood + (i % 2)) as 1 | 2 | 3 | 4 | 5),
      sleepQuality: (mood >= 4 ? 4 : mood <= 2 ? 2 : 3) as 1 | 2 | 3 | 4 | 5,
      note: i === aminaPattern.length - 4 ? 'Group project deadline moved up. Felt a bit overwhelmed.' : null,
      createdAt: at(day, 20, 15),
    });
  });
  for (const s of otherStudents) {
    for (let d = -29; d <= 0; d += 1 + Math.floor(rand() * 3)) {
      moods.push({
        id: id('mood'),
        userId: s.id,
        mood: (1 + Math.floor(rand() * 5)) as MoodLevel,
        stress: (1 + Math.floor(rand() * 5)) as 1 | 2 | 3 | 4 | 5,
        sleepQuality: (1 + Math.floor(rand() * 5)) as 1 | 2 | 3 | 4 | 5,
        note: null,
        createdAt: at(d, 19),
      });
    }
  }

  /* Check-ins */
  const checkins: WellnessCheckin[] = [];
  const addCheckin = (userId: string, type: (typeof CHECKINS)[number]['type'], day: number, bias: number) => {
    const def = CHECKINS.find((c) => c.type === type)!;
    const answers = Object.fromEntries(def.questions.map((q) => [q.id, Math.min(3, Math.max(0, Math.round(bias + rand() * 1.4 - 0.7)))]));
    checkins.push({ id: id('chk'), userId, type, answers, ...scoreCheckin(def, answers), createdAt: at(day, 18) });
  };
  addCheckin(student.id, 'academic', -2, 1.6);
  addCheckin(student.id, 'sleep', -6, 1.4);
  addCheckin(student.id, 'general', -13, 0.9);
  for (const s of otherStudents) {
    for (let w = 0; w < 4; w++) addCheckin(s.id, CHECKINS[Math.floor(rand() * CHECKINS.length)].type, -w * 7 - Math.floor(rand() * 6), rand() * 2.5);
  }

  /* Journal */
  const journal: JournalEntry[] = [
    {
      id: id('jr'),
      userId: student.id,
      title: 'After the database CAT',
      body: 'It went better than I expected. I was nervous at the start but the breathing exercise helped me settle. Need to start revising for the accounting paper earlier this time.',
      createdAt: at(-3, 21),
      updatedAt: at(-3, 21),
    },
    {
      id: id('jr'),
      userId: student.id,
      title: 'Small wins',
      body: 'Went for a walk with Halima after class. Felt lighter afterwards. Want to do that twice a week.',
      createdAt: at(-8, 20),
      updatedAt: at(-8, 20),
    },
  ];

  /* Chat history for the demo student */
  const chatSessions: ChatSession[] = [];
  const chatMessages: ChatMessage[] = [];
  const addConversation = (title: string, topic: string, day: number, turns: [string, string][]) => {
    const sid = id('chat');
    let minute = 0;
    for (const [u, a] of turns) {
      chatMessages.push({ id: id('msg'), sessionId: sid, role: 'user', content: u, riskLevel: 1, reported: false, resourceIds: [], language: 'en', fromVoice: false, createdAt: at(day, 17, minute++) });
      chatMessages.push({ id: id('msg'), sessionId: sid, role: 'assistant', content: a, riskLevel: 1, reported: false, resourceIds: topic === 'academic_stress' ? ['res-exam-stress'] : topic === 'sleep' ? ['res-better-sleep'] : [], language: 'en', fromVoice: false, createdAt: at(day, 17, minute++) });
    }
    chatSessions.push({
      id: sid,
      userId: student.id,
      title,
      topic,
      lastMessagePreview: turns[turns.length - 1][1].slice(0, 90),
      highestRiskLevel: 1,
      createdAt: at(day, 17),
      updatedAt: at(day, 17, minute),
    });
  };
  addConversation('Academic stress', 'academic_stress', 0, [
    [
      'I have exams next week and I am struggling to organise my time.',
      "It sounds like your studies are putting a lot of pressure on you right now. That's a really common experience, especially around assessments.\n\nA few things that might help:\n• List everything that is due, then pick the single most urgent task.\n• Break that task into a first step you can finish in 25 minutes.\n\nWhat feels like the biggest pressure at the moment?",
    ],
  ]);
  addConversation('Feeling overwhelmed', 'feelings', -1, [
    [
      'Everything feels like too much this week.',
      "Thank you for telling me how you're feeling. I'm here to listen and help you think things through.\n\nA few things that might help:\n• Try naming what you're feeling as specifically as you can.\n• A short walk, some water and a few slow breaths can help create a little space.\n\nWould you like to tell me a little more about what has been happening?",
    ],
  ]);
  addConversation('Sleep difficulties', 'sleep', -4, [
    [
      "I keep waking up at 3am and can't get back to sleep.",
      "Sleep difficulties can affect everything — mood, focus and energy — so it's understandable that this is on your mind.\n\nA few things that might help:\n• Aim for a consistent wake-up time, even after a poor night.\n• If you can't sleep after about 20 minutes, get up and do something calm in dim light.\n\nWhat does a typical evening look like for you at the moment?",
    ],
  ]);
  addConversation('Personal concerns', 'personal', -5, [
    [
      'I miss home a lot.',
      "Feeling homesick is very common, especially in your first years at university. Staying in touch with home while also building small routines here can help.\n\nIs there anyone at university you feel comfortable spending time with?",
    ],
  ]);

  /* Counselling requests & appointments */
  const requests: CounsellingRequest[] = [];
  const appointments: Appointment[] = [];
  const reasons: CounsellingReason[] = ['academic_stress', 'anxiety', 'personal_concern', 'relationship_concern', 'emotional_wellbeing', 'other'];
  const mkRequest = (
    s: MockUser,
    reason: CounsellingReason,
    status: CounsellingRequest['status'],
    createdDay: number,
    c: MockUser | null,
    details: string | null,
    urgency: CounsellingRequest['urgency'] = 'routine',
  ): CounsellingRequest => {
    const r: CounsellingRequest = {
      id: id('req'),
      studentId: s.id,
      studentName: s.fullName,
      studentEmail: s.email,
      reason,
      preferredDate: toLocalDateString(addDays(new Date(), Math.max(1, createdDay + 4))),
      preferredTime: (['morning', 'afternoon', 'evening'] as const)[Math.floor(rand() * 3)],
      preferredMode: (['in_person', 'video', 'phone'] as const)[Math.floor(rand() * 3)],
      details,
      urgency,
      status,
      counsellorId: c?.id ?? null,
      counsellorName: c?.fullName ?? null,
      createdAt: at(createdDay, 10),
      updatedAt: at(createdDay, 15),
      isDemo: true,
    };
    requests.push(r);
    return r;
  };
  const mkAppt = (r: CounsellingRequest, day: number, hour: number, status: Appointment['status']) => {
    appointments.push({
      id: id('appt'),
      requestId: r.id,
      studentId: r.studentId,
      studentName: r.studentName,
      counsellorId: r.counsellorId!,
      counsellorName: r.counsellorName!,
      startsAt: at(day, hour),
      durationMin: 50,
      mode: r.preferredMode,
      location: r.preferredMode === 'in_person' ? 'Counselling Office, Room 4' : r.preferredMode === 'video' ? 'Video link sent by email' : 'Counsellor will call you',
      status,
      reference: 'UMB-' + (100000 + appointments.length * 7919).toString(36).toUpperCase().slice(-6).padStart(6, 'Q'),
      createdAt: r.updatedAt,
      isDemo: true,
    });
  };

  const aminaReq = mkRequest(student, 'academic_stress', 'scheduled', -3, counsellor, 'Feeling a lot of pressure ahead of end-of-semester exams and finding it hard to plan.');
  mkAppt(aminaReq, 2, 10, 'scheduled');
  const aminaPast = mkRequest(student, 'emotional_wellbeing', 'completed', -40, counsellor, null);
  mkAppt(aminaPast, -33, 14, 'completed');

  const [brian, fatuma, kevin, halima, yusuf, grace] = otherStudents;
  mkRequest(brian, 'anxiety', 'pending', -1, null, 'Struggling with worry before presentations.');
  mkRequest(halima, 'personal_concern', 'pending', 0, null, 'Adjusting to university and living away from home.', 'priority');
  mkRequest(grace, 'other', 'pending', -2, null, null);
  const r4 = mkRequest(fatuma, 'relationship_concern', 'assigned', -2, counsellor, 'Ongoing conflict with roommate.');
  void r4;
  const r5 = mkRequest(kevin, 'academic_stress', 'scheduled', -5, counsellor, 'Final-year project deadlines.');
  mkAppt(r5, 1, 14, 'scheduled');
  const r6 = mkRequest(yusuf, 'emotional_wellbeing', 'completed', -20, counsellor, null);
  mkAppt(r6, -14, 11, 'completed');
  const r7 = mkRequest(brian, 'academic_stress', 'cancelled', -25, counsellor2, null);
  mkAppt(r7, -18, 9, 'cancelled');
  const r8 = mkRequest(grace, reasons[4], 'completed', -30, counsellor2, null);
  mkAppt(r8, -24, 15, 'completed');

  const tasks: FollowUpTask[] = [
    { id: id('task'), counsellorId: counsellor.id, studentId: yusuf.id, studentName: yusuf.fullName, title: 'Send follow-up resources on sleep routine', dueAt: at(1, 12), done: false },
    { id: id('task'), counsellorId: counsellor.id, studentId: fatuma.id, studentName: fatuma.fullName, title: 'Propose appointment times', dueAt: at(0, 16), done: false },
    { id: id('task'), counsellorId: counsellor.id, studentId: student.id, studentName: student.fullName, title: 'Review study-plan progress at next session', dueAt: at(2, 10), done: false },
  ];

  const availability: Record<string, AvailabilitySlot[]> = {
    [counsellor.id]: [
      { weekday: 1, start: '09:00', end: '13:00' },
      { weekday: 2, start: '10:00', end: '16:00' },
      { weekday: 3, start: '09:00', end: '13:00' },
      { weekday: 4, start: '13:00', end: '17:00' },
      { weekday: 5, start: '09:00', end: '12:00' },
    ],
    [counsellor2.id]: [
      { weekday: 1, start: '13:00', end: '17:00' },
      { weekday: 3, start: '13:00', end: '17:00' },
      { weekday: 5, start: '13:00', end: '16:00' },
    ],
  };

  const exams: Exam[] = [
    { id: id('exam'), userId: student.id, title: 'Database Systems (BIT 2201)', examAt: at(6, 9), location: 'Exam Hall A', createdAt: at(-10, 12) },
    { id: id('exam'), userId: student.id, title: 'Financial Accounting II', examAt: at(9, 14), location: 'Lecture Theatre 2', createdAt: at(-10, 12) },
  ];
  const goals: Goal[] = [
    { id: 'goal-walk', userId: student.id, title: 'Walk for 20 minutes', targetPerWeek: 4, createdAt: at(-12, 9), archived: false },
    { id: 'goal-sleep', userId: student.id, title: 'Screens off by 11 pm', targetPerWeek: 5, createdAt: at(-12, 9), archived: false },
  ];
  const goalCheckins = [-1, -2, -4, -5].map((d) => ({ goalId: 'goal-walk', userId: student.id, day: at(d, 12).slice(0, 10) }))
    .concat([-1, -3].map((d) => ({ goalId: 'goal-sleep', userId: student.id, day: at(d, 12).slice(0, 10) })));
  const activities: ActivityCompletion[] = [
    { id: id('act'), userId: student.id, kind: 'exercise', refId: 'ex-breathing-box', durationMin: 3, createdAt: at(-1, 13) },
    { id: id('act'), userId: student.id, kind: 'exercise', refId: 'ex-breathing-478', durationMin: 4, createdAt: at(-2, 22) },
    { id: id('act'), userId: student.id, kind: 'focus', refId: null, durationMin: 25, createdAt: at(-1, 15) },
    { id: id('act'), userId: student.id, kind: 'focus', refId: null, durationMin: 25, createdAt: at(-1, 16) },
    { id: id('act'), userId: student.id, kind: 'exercise', refId: 'ex-mindful-pause', durationMin: 3, createdAt: at(-3, 10) },
  ];
  const enrollments = [{ userId: student.id, challengeId: 'breathe-7', startedAt: at(-2, 8) }];

  const peerPosts: MockDb['peerPosts'] = [
    { id: 'post-demo-1', authorId: brian.id, alias: 'Steady Falcon', topic: 'academic', body: 'Anyone else feel like they are always behind before exams? I made a simple timetable with breaks this week and it actually helped a bit.', status: 'published', commentCount: 2, riskLevel: 1, flags: [], createdAt: at(-1, 19) },
    { id: 'post-demo-2', authorId: fatuma.id, alias: 'Gentle Acacia', topic: 'loneliness', body: 'First year here and I miss home a lot. Some days it is hard to start conversations with people in my class.', status: 'published', commentCount: 1, riskLevel: 1, flags: [], createdAt: at(-2, 21) },
    { id: 'post-demo-3', authorId: kevin.id, alias: 'Quiet River', topic: 'sleep', body: 'What helps you switch off at night? My mind keeps going over my project.', status: 'published', commentCount: 0, riskLevel: 1, flags: [], createdAt: at(-3, 23) },
  ];
  const peerComments: MockDb['peerComments'] = [
    { id: 'cmt-demo-1', postId: 'post-demo-1', authorId: halima.id, alias: 'Kind Heron', body: 'Same here. Breaking revision into small chunks helps me.', status: 'published', riskLevel: 1, flags: [], createdAt: at(-1, 20) },
    { id: 'cmt-demo-2', postId: 'post-demo-1', authorId: brian.id, alias: 'Original poster', body: 'Thanks, I will try that too.', status: 'published', riskLevel: 1, flags: [], createdAt: at(-1, 21) },
    { id: 'cmt-demo-3', postId: 'post-demo-2', authorId: grace.id, alias: 'Warm Meadow', body: 'It gets easier. Joining a club helped me meet people.', status: 'published', riskLevel: 1, flags: [], createdAt: at(-2, 22) },
  ];

  const notifications: AppNotification[] = [
    { id: id('ntf'), userId: student.id, kind: 'appointment', title: 'Appointment scheduled', body: 'Your counselling session with Dr. Mariam Yusuf has been scheduled.', read: false, createdAt: at(-2, 15) },
    { id: id('ntf'), userId: student.id, kind: 'recommendation', title: 'Try a 3-minute reset', body: 'A short mindful pause can help between study sessions.', read: true, createdAt: at(-3, 9) },
    { id: id('ntf'), userId: counsellor.id, kind: 'counselling', title: 'New priority request', body: 'A new priority counselling request is waiting in the queue.', read: false, createdAt: at(0, 9) },
  ];

  const audit: AuditLogEntry[] = [
    { id: id('aud'), actorId: admin.id, actorName: admin.fullName, action: 'settings.update', target: 'Emergency contacts', createdAt: at(-6, 11) },
    { id: id('aud'), actorId: admin.id, actorName: admin.fullName, action: 'resource.publish', target: 'Managing exam stress', createdAt: at(-9, 14) },
    { id: id('aud'), actorId: counsellor.id, actorName: counsellor.fullName, action: 'request.schedule', target: 'Counselling request', createdAt: at(-3, 15) },
  ];

  return {
    version: MOCK_DB_VERSION,
    users: [...students, counsellor, counsellor2, admin],
    moods,
    checkins,
    journal,
    chatSessions,
    chatMessages,
    resources: clone(SEED_RESOURCES),
    exercises: clone(SEED_EXERCISES),
    requests,
    appointments,
    tasks,
    availability,
    notifications,
    emergencyContacts: clone([...OFFLINE_EMERGENCY_CONTACTS, ...DEMO_UNIVERSITY_CONTACTS]).sort((a, b) => a.sortOrder - b.sortOrder),
    settings: { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() },
    audit,
    reports: [],
    blocks: [],
    waitlist: [],
    exams,
    goals,
    goalCheckins,
    activities,
    enrollments,
    peerPosts,
    peerComments,
    peerReports: [],
    supportServices: clone(DEMO_SUPPORT_SERVICES),
    pushTokens: [],
    safetyEvents: [
      { level: 2, createdAt: at(-9, 13) },
      { level: 2, createdAt: at(-4, 22) },
      { level: 3, createdAt: at(-12, 23) },
    ],
  };
}

/* ---------- Demo-only contacts (mock mode). Live data comes from the database. ---------- */

const DEMO_UNIVERSITY_CONTACTS: EmergencyContact[] = [
  {
    id: 'ec-counselling',
    kind: 'counselling',
    label: 'UMMA University Counselling Office',
    description: 'Confidential support from university counsellors.',
    phone: '+254 700 000 000',
    availability: 'Mon–Fri, 8:00 AM – 5:00 PM',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'ec-campus',
    kind: 'campus',
    label: 'Campus Security',
    description: 'On-campus safety and urgent assistance.',
    phone: '+254 700 000 001',
    availability: '24 hours',
    sortOrder: 3,
    active: true,
  },
];

const DEMO_SUPPORT_SERVICES: SupportService[] = [
  { id: 'svc-counselling', name: 'Counselling & Psychological Services', category: 'counselling', description: 'Free, confidential counselling for all students. Book through UMMABot or visit the office.', phone: '+254 700 000 000', email: 'counselling@umma.ac.ke', location: 'Student Affairs Block, Ground Floor', hours: 'Mon–Fri, 8:00 AM – 5:00 PM', sortOrder: 1, active: true },
  { id: 'svc-dean', name: 'Dean of Students', category: 'welfare', description: 'Student welfare, accommodation, conduct and general concerns.', phone: '+254 700 000 002', email: 'deanofstudents@umma.ac.ke', location: 'Administration Block', hours: 'Mon–Fri, 8:00 AM – 5:00 PM', sortOrder: 2, active: true },
  { id: 'svc-health', name: 'University Health Centre', category: 'health', description: 'Medical care, first aid and referrals.', phone: '+254 700 000 003', email: null, location: 'Health Centre, Main Campus', hours: 'Mon–Sat, 8:00 AM – 6:00 PM', sortOrder: 3, active: true },
  { id: 'svc-academic', name: 'Academic Advising', category: 'academic', description: 'Help with course planning, deferrals, academic difficulties and appeals.', phone: null, email: 'academics@umma.ac.ke', location: 'Registry / Faculty offices', hours: 'Mon–Fri, 9:00 AM – 4:00 PM', sortOrder: 4, active: true },
  { id: 'svc-finance', name: 'Finance & Bursaries Office', category: 'welfare', description: 'Fees, bursaries, scholarships and financial hardship support.', phone: '+254 700 000 004', email: 'finance@umma.ac.ke', location: 'Administration Block', hours: 'Mon–Fri, 8:00 AM – 4:30 PM', sortOrder: 5, active: true },
  { id: 'svc-chaplaincy', name: 'Spiritual & Religious Support', category: 'spiritual', description: 'Spiritual guidance and pastoral care.', phone: null, email: null, location: 'University Mosque', hours: 'Daily', sortOrder: 6, active: true },
  { id: 'svc-disability', name: 'Disability & Inclusion Support', category: 'welfare', description: 'Reasonable adjustments, accessibility and exam arrangements.', phone: null, email: 'inclusion@umma.ac.ke', location: 'Student Affairs Block', hours: 'Mon–Fri, 9:00 AM – 4:00 PM', sortOrder: 7, active: true },
  { id: 'svc-security', name: 'Campus Security', category: 'safety', description: 'Safety concerns and urgent assistance on campus, 24 hours.', phone: '+254 700 000 001', email: null, location: 'Main Gate', hours: '24 hours', sortOrder: 8, active: true },
];
