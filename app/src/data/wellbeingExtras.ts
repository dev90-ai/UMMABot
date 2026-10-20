import type { ActivityCompletion, MoodEntry, PeerTopic, SupportService } from '@/types/domain';

/* ---------------------------------------------------------------------------
 * Wellness challenges. Progress is computed from the student's own activity
 * log and mood entries since they joined — nothing extra is stored.
 * ------------------------------------------------------------------------- */

export interface ChallengeDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  days: number;
  target: number;
  unit: string;
  progress: (data: { activities: ActivityCompletion[]; moods: MoodEntry[]; since: string }) => number;
}

const distinctDays = (dates: string[]) => new Set(dates.map((d) => d.slice(0, 10))).size;

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'breathe-7',
    title: '7-day calm breathing',
    description: 'Complete one breathing exercise a day for a week.',
    icon: 'wind',
    days: 7,
    target: 7,
    unit: 'days',
    progress: ({ activities, since }) =>
      distinctDays(activities.filter((a) => a.kind === 'exercise' && a.refId?.startsWith('ex-breathing') && a.createdAt >= since).map((a) => a.createdAt)),
  },
  {
    id: 'mood-7',
    title: 'Check in for 7 days',
    description: 'Log how you feel every day for a week to start seeing patterns.',
    icon: 'activity',
    days: 7,
    target: 7,
    unit: 'days',
    progress: ({ moods, since }) => distinctDays(moods.filter((m) => m.createdAt >= since).map((m) => m.createdAt)),
  },
  {
    id: 'focus-10',
    title: 'Focused study week',
    description: 'Complete 10 focus sessions with proper breaks in 7 days.',
    icon: 'clock',
    days: 7,
    target: 10,
    unit: 'sessions',
    progress: ({ activities, since }) => activities.filter((a) => a.kind === 'focus' && a.createdAt >= since).length,
  },
  {
    id: 'journal-5',
    title: 'Reflect 5 times',
    description: 'Write five journal reflections within two weeks.',
    icon: 'edit-3',
    days: 14,
    target: 5,
    unit: 'entries',
    progress: ({ activities, since }) => activities.filter((a) => a.kind === 'journal' && a.createdAt >= since).length,
  },
  {
    id: 'mindful-5',
    title: 'Mindful moments',
    description: 'Do five mindfulness, grounding or relaxation exercises in a week.',
    icon: 'sun',
    days: 7,
    target: 5,
    unit: 'exercises',
    progress: ({ activities, since }) =>
      activities.filter((a) => a.kind === 'exercise' && !!a.refId && !a.refId.startsWith('ex-breathing') && a.createdAt >= since).length,
  },
];

export const getChallenge = (id: string) => CHALLENGES.find((c) => c.id === id);

/* ---------------------------------------------------------------------------
 * Anonymous peer support
 * ------------------------------------------------------------------------- */

export const PEER_TOPICS: { key: PeerTopic; label: string; icon: string }[] = [
  { key: 'academic', label: 'Academic pressure', icon: 'book' },
  { key: 'anxiety', label: 'Stress & anxiety', icon: 'wind' },
  { key: 'relationships', label: 'Relationships', icon: 'users' },
  { key: 'loneliness', label: 'Loneliness', icon: 'user' },
  { key: 'sleep', label: 'Sleep', icon: 'moon' },
  { key: 'general', label: 'General', icon: 'message-circle' },
];
export const PEER_TOPIC_LABEL = Object.fromEntries(PEER_TOPICS.map((t) => [t.key, t.label])) as Record<PeerTopic, string>;

export const COMMUNITY_RULES = [
  'Stay anonymous: never share names, phone numbers, student numbers, emails or social-media handles — yours or anyone else’s.',
  'Be kind and supportive. No bullying, hate speech, harassment or judgement.',
  'Share experiences, not medical advice or diagnoses.',
  'Do not post about self-harm methods or anything that could put others at risk.',
  'If you or someone else is in danger, use Emergency Support instead of posting.',
  'Posts are screened automatically, and counsellors review anything flagged. Breaking the rules may lead to removal.',
];

/* ---------------------------------------------------------------------------
 * UMMA Support Directory — PLACEHOLDER details. An administrator must verify
 * every entry (Admin → Settings → Support directory) before real use.
 * ------------------------------------------------------------------------- */

export const SUPPORT_CATEGORY_LABEL: Record<SupportService['category'], string> = {
  counselling: 'Counselling',
  health: 'Health',
  academic: 'Academic support',
  welfare: 'Student welfare',
  spiritual: 'Spiritual support',
  safety: 'Safety & security',
  other: 'Other services',
};

export const SUPPORT_CATEGORY_ICON: Record<SupportService['category'], string> = {
  counselling: 'message-square',
  health: 'plus-square',
  academic: 'book-open',
  welfare: 'users',
  spiritual: 'sun',
  safety: 'shield',
  other: 'info',
};


export const REPORT_REASONS = ['Shares personal information', 'Bullying or harassment', 'Harmful or unsafe content', 'Spam or off-topic', 'Something else'];
