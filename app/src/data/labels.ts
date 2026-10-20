import type {
  CounsellingReason,
  CounsellingStatus,
  MoodLevel,
  PreferredTime,
  RiskLevel,
  SessionMode,
} from '@/types/domain';

export const CHAT_TOPICS: { key: string; label: string; icon: string; prompt: string }[] = [
  { key: 'academic_stress', label: 'Academic Stress', icon: 'book', prompt: "I'm feeling stressed about my studies." },
  { key: 'anxiety', label: 'Anxiety and Worry', icon: 'wind', prompt: "I've been feeling anxious and worried lately." },
  { key: 'sleep', label: 'Sleep Problems', icon: 'moon', prompt: "I've been having trouble sleeping." },
  { key: 'relationships', label: 'Relationships', icon: 'users', prompt: "I'd like to talk about a relationship that's on my mind." },
  { key: 'loneliness', label: 'Loneliness', icon: 'user', prompt: "I've been feeling lonely recently." },
  { key: 'motivation', label: 'Motivation', icon: 'trending-up', prompt: "I'm struggling to find motivation." },
  { key: 'personal', label: 'Personal Concerns', icon: 'lock', prompt: 'I have something personal on my mind.' },
  { key: 'feelings', label: 'Talk About How I Feel', icon: 'message-circle', prompt: "I'd like to talk about how I'm feeling." },
];

export const MOOD_LABEL: Record<MoodLevel, string> = {
  1: 'Very Low',
  2: 'Low',
  3: 'Okay',
  4: 'Good',
  5: 'Very Good',
};

export const SCALE_LABEL = {
  stress: { 1: 'Very low', 2: 'Low', 3: 'Moderate', 4: 'High', 5: 'Very high' },
  sleep: { 1: 'Poor', 2: 'Fair', 3: 'Okay', 4: 'Good', 5: 'Very good' },
} as const;

export const REASON_LABEL: Record<CounsellingReason, string> = {
  academic_stress: 'Academic Stress',
  anxiety: 'Anxiety',
  personal_concern: 'Personal Concern',
  relationship_concern: 'Relationship Concern',
  emotional_wellbeing: 'Emotional Wellbeing',
  other: 'Other',
};

export const STATUS_LABEL: Record<CounsellingStatus, string> = {
  pending: 'Pending',
  assigned: 'Assigned',
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const STATUS_DESCRIPTION: Record<CounsellingStatus, string> = {
  pending: 'Your request has been received and is waiting to be reviewed by the counselling team.',
  assigned: 'A counsellor has been assigned and will propose an appointment time shortly.',
  scheduled: 'Your appointment has been scheduled. See the details below.',
  completed: 'This counselling session has been completed.',
  cancelled: 'This request has been cancelled.',
};

export const TIME_LABEL: Record<PreferredTime, string> = {
  morning: 'Morning (8–12)',
  afternoon: 'Afternoon (12–4)',
  evening: 'Evening (4–6)',
};

export const MODE_LABEL: Record<SessionMode, string> = {
  in_person: 'In person',
  video: 'Video call',
  phone: 'Phone call',
};

export const RISK_LABEL: Record<RiskLevel, string> = {
  1: 'General support',
  2: 'Concerning',
  3: 'Crisis',
};
