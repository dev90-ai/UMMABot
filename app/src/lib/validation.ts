import { z } from 'zod';

import { AppError } from './errors';

/* ---------- Sanitisation ---------- */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Removes control characters and trims; keeps newlines for multi-line text. */
export function sanitizeText(input: string, maxLength = 4000): string {
  return input
    .replace(CONTROL_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, maxLength);
}

const cleanString = (max: number) =>
  z.string().transform((v) => sanitizeText(v, max));

/* ---------- Field schemas ---------- */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address.' }));

export const universityEmailSchema = emailSchema.refine((email) => STUDENT_EMAIL.test(email) || STAFF_EMAIL.test(email), {
  error: 'Use your UMMA University email, e.g. 53438@students.umma.ac.ke (staff: name@umma.ac.ke).',
});

export const passwordSchema = z
  .string()
  .min(10, { error: 'Use at least 10 characters.' })
  .max(128, { error: 'Password is too long.' })
  .regex(/[a-z]/, { error: 'Include a lowercase letter.' })
  .regex(/[A-Z]/, { error: 'Include an uppercase letter.' })
  .regex(/[0-9]/, { error: 'Include a number.' })
  .regex(/[^A-Za-z0-9]/, { error: 'Include a symbol.' });

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, { error: 'Enter your full name.' })
  .max(80, { error: 'Name is too long.' })
  .regex(/^[\p{L}][\p{L}' .-]+$/u, { error: 'Use letters, spaces, hyphens or apostrophes only.' });

/** UMMA registration number: programme / year / number, e.g. BBIT/2024/53438. */
export const studentIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}\/(19|20)\d{2}\/\d{3,8}$/, { error: 'Use your registration number, e.g. BBIT/2024/53438.' });

/** Students: <registration number>@students.umma.ac.ke (e.g. 53438@students.umma.ac.ke). Staff: name@umma.ac.ke. */
export const STUDENT_EMAIL = /^(\d{3,8})@students\.umma\.ac\.ke$/;
const STAFF_EMAIL = /^[^@\s]+@umma\.ac\.ke$/;

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{3,20}$/, { error: 'Enter a valid phone number.' });

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Use HH:MM (24-hour) format.' });

/* ---------- Auth ---------- */

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Enter your password.' }).max(128),
});

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    email: universityEmailSchema,
    studentId: studentIdSchema.optional().or(z.literal('').transform(() => undefined)),
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { error: 'You must accept the Terms and Privacy Policy.' }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    error: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((v) => !STUDENT_EMAIL.test(v.email) || !!v.studentId, {
    error: 'Enter your registration number, e.g. BBIT/2024/53438.',
    path: ['studentId'],
  })
  .refine((v) => !STUDENT_EMAIL.test(v.email) || !v.studentId || v.studentId.split('/').pop() === STUDENT_EMAIL.exec(v.email)?.[1], {
    error: 'The number in your email must match your registration number.',
    path: ['email'],
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, { error: 'Enter your current password.' }), newPassword: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { error: 'Passwords do not match.', path: ['confirmPassword'] });

/* ---------- Student data ---------- */

export const chatMessageSchema = z
  .object({
    sessionId: z.string().min(1).nullable(),
    content: cleanString(2000),
    topic: z.string().max(60).nullable().optional(),
    // Voice message: base64 audio (≈ 60 s max), transcribed on the server and never stored.
    audio: z
      .object({ base64: z.string().min(100).max(1_400_000), mimeType: z.string().max(40) })
      .optional(),
  })
  .refine((v) => v.content.length > 0 || !!v.audio, { error: 'Type a message first.', path: ['content'] });

export const examSchema = z.object({
  title: cleanString(80).pipe(z.string().min(2, { error: 'Add the exam or course name.' })),
  examAt: z.iso.datetime({ offset: true, error: 'Choose the exam date and time.' }),
  location: cleanString(80).nullable(),
});

export const goalSchema = z.object({
  title: cleanString(80).pipe(z.string().min(2, { error: 'Describe your goal in a few words.' })),
  targetPerWeek: z.number().int().min(1).max(7),
});

export const peerPostSchema = z.object({
  topic: z.enum(['academic', 'anxiety', 'relationships', 'loneliness', 'sleep', 'general']),
  body: cleanString(1500).pipe(z.string().min(10, { error: 'Write at least a sentence (10+ characters).' })),
});

export const peerCommentSchema = cleanString(800).pipe(z.string().min(2, { error: 'Write a short reply first.' }));

export const supportServiceSchema = z.object({
  name: cleanString(100).pipe(z.string().min(2, { error: 'Add a name.' })),
  category: z.enum(['counselling', 'health', 'academic', 'welfare', 'spiritual', 'safety', 'other']),
  description: cleanString(300),
  phone: phoneSchema.nullable().or(z.literal('').transform(() => null)),
  email: emailSchema.nullable().or(z.literal('').transform(() => null)),
  location: cleanString(120).nullable(),
  hours: cleanString(80).nullable(),
  sortOrder: z.number().int().min(0).max(99),
  active: z.boolean(),
});

export const blockSchema = z
  .object({
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    reason: cleanString(120).nullable(),
  })
  .refine((v) => v.endsAt > v.startsAt, { error: 'The end time must be after the start time.', path: ['endsAt'] });

export const renameSessionSchema = z.object({
  title: cleanString(60).pipe(z.string().min(1, { error: 'Enter a name.' })),
});

const scale = z.number().int().min(1).max(5);

export const moodEntrySchema = z.object({
  mood: scale,
  stress: scale.nullable(),
  sleepQuality: scale.nullable(),
  note: cleanString(500).nullable(),
});

export const journalSchema = z.object({
  title: cleanString(80).pipe(z.string().min(1, { error: 'Add a title.' })),
  body: cleanString(5000).pipe(z.string().min(1, { error: 'Write something first.' })),
});

export const profileUpdateSchema = z.object({
  fullName: fullNameSchema,
  phone: phoneSchema.nullable().or(z.literal('').transform(() => null)),
  programme: cleanString(80).nullable(),
  faculty: cleanString(80).nullable(),
  yearOfStudy: z.number().int().min(1).max(8).nullable(),
});

function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const counsellingRequestSchema = z.object({
  reason: z.enum(['academic_stress', 'anxiety', 'personal_concern', 'relationship_concern', 'emotional_wellbeing', 'other'], {
    error: 'Choose a reason for support.',
  }),
  preferredDate: z
    .iso.date({ error: 'Choose a preferred date.' })
    .refine((d) => d >= todayIso(), { error: 'Choose today or a future date.' }),
  preferredTime: z.enum(['morning', 'afternoon', 'evening'], { error: 'Choose a preferred time.' }),
  preferredMode: z.enum(['in_person', 'video', 'phone']),
  details: cleanString(1000).nullable(),
  urgency: z.enum(['routine', 'priority']),
});

/* ---------- Counsellor ---------- */

export const scheduleAppointmentSchema = z.object({
  requestId: z.string().min(1),
  startsAt: z.iso.datetime({ offset: true, error: 'Choose a valid date and time.' }).refine((d) => new Date(d).getTime() > Date.now(), {
    error: 'The appointment must be in the future.',
  }),
  durationMin: z.number().int().min(15).max(120),
  mode: z.enum(['in_person', 'video', 'phone']),
  location: cleanString(120).pipe(z.string().min(2, { error: 'Add a location or meeting link.' })),
});

export const availabilitySchema = z.array(
  z.object({ weekday: z.number().int().min(1).max(7), start: timeSchema, end: timeSchema }).refine((s) => s.start < s.end, {
    error: 'End time must be after start time.',
  }),
);

/* ---------- Admin ---------- */

const resourceCategories = [
  'mental_health',
  'academic_stress',
  'anxiety',
  'sleep',
  'relationships',
  'emotional_wellbeing',
  'study_life_balance',
  'self_care',
  'counselling',
  'emergency_support',
] as const;

export const resourceSchema = z.object({
  title: cleanString(120).pipe(z.string().min(3, { error: 'Add a title (3+ characters).' })),
  category: z.enum(resourceCategories),
  summary: cleanString(240).pipe(z.string().min(10, { error: 'Add a short description (10+ characters).' })),
  body: cleanString(12000).pipe(z.string().min(40, { error: 'Add detailed information (40+ characters).' })),
  recommendedActions: z.array(cleanString(200)).max(10).transform((a) => a.filter(Boolean)),
  relatedIds: z.array(z.string()).max(6),
  readMinutes: z.number().int().min(1).max(60),
  status: z.enum(['draft', 'published']),
});

export const emergencyContactSchema = z.object({
  kind: z.enum(['emergency', 'counselling', 'campus', 'crisis_line']),
  label: cleanString(80).pipe(z.string().min(2, { error: 'Add a name.' })),
  description: cleanString(200),
  phone: phoneSchema,
  availability: cleanString(80),
  sortOrder: z.number().int().min(0).max(99),
  active: z.boolean(),
});

export const adminSettingsSchema = z.object({
  aiEnabled: z.boolean(),
  aiModel: z.string().trim().min(3).max(60),
  aiDisclaimer: cleanString(400).pipe(z.string().min(10)),
  maxMessagesPerHour: z.number().int().min(5).max(500),
  universitySupportEmail: emailSchema,
  universitySupportPhone: phoneSchema,
  counsellingOfficeLocation: cleanString(120),
  privacyContactEmail: emailSchema,
  notificationsEnabled: z.boolean(),
  defaultCheckinReminderTime: timeSchema,
  dataRetentionDays: z.number().int().min(30).max(3650),
  crisisMessageEn: cleanString(1500).pipe(z.string().min(40, { error: 'The crisis message is too short.' })),
  crisisMessageSo: cleanString(1500).pipe(z.string().min(40, { error: 'The Somali crisis message is too short.' })),
  bookingSlotMinutes: z.number().int().min(30).max(120),
  maxActiveBookingsPerStudent: z.number().int().min(1).max(5),
});

/* ---------- Helper ---------- */

/**
 * Parses `data` with `schema`. On failure throws an AppError('validation')
 * whose fieldErrors maps the first message for each field.
 */
export function validate<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_form';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const first = result.error.issues[0]?.message ?? 'Please check the highlighted fields.';
  throw new AppError('validation', first, { fieldErrors });
}

export type RegisterInput = z.input<typeof registerSchema>;
export type CounsellingRequestInput = z.input<typeof counsellingRequestSchema>;
export type ResourceInput = z.input<typeof resourceSchema>;
export type EmergencyContactInput = z.input<typeof emergencyContactSchema>;
export type AdminSettingsInput = z.input<typeof adminSettingsSchema>;
export type MoodEntryInput = z.input<typeof moodEntrySchema>;
export type ScheduleAppointmentInput = z.input<typeof scheduleAppointmentSchema>;
export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;
