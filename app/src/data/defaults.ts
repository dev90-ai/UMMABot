import type { AdminSettings, EmergencyContact, Preferences } from '@/types/domain';

export const DEFAULT_PREFERENCES: Preferences = {
  notifications: {
    appointmentReminders: true,
    checkinReminders: false,
    checkinReminderTime: '19:00',
    counsellingUpdates: true,
    recommendations: false,
    wellnessReminderTime: '13:00',
    examReminders: true,
    studyBreakReminders: true,
    universityUpdates: false,
  },
  ai: { tone: 'balanced', responseLength: 'concise', usePersonalization: true, language: 'auto', autoReadAloud: false },
  privacy: { saveChatHistory: true, shareCheckinSummaryWithCounsellor: false, anonymousAnalytics: true },
  conversation: { autoDeleteDays: 0, showSuggestedTopics: true },
};

export function mergePreferences(base: Preferences, patch: Partial<{ [K in keyof Preferences]: Partial<Preferences[K]> }>): Preferences {
  return {
    notifications: { ...base.notifications, ...patch.notifications },
    ai: { ...base.ai, ...patch.ai },
    privacy: { ...base.privacy, ...patch.privacy },
    conversation: { ...base.conversation, ...patch.conversation },
  };
}

/**
 * Offline safety net for the crisis screen ONLY (first launch with no network).
 * Kenyan national lines that never change. University numbers are not in the
 * code: administrators manage them in Admin → Settings → Emergency contacts,
 * and the app caches the latest list on the device.
 */
export const OFFLINE_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'ec-emergency',
    kind: 'emergency',
    label: 'Emergency services',
    description: 'Police, ambulance and fire — for immediate danger.',
    phone: '999',
    availability: '24 hours',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'ec-crisis',
    kind: 'crisis_line',
    label: 'Kenya Red Cross Toll-Free Line',
    description: 'Free, confidential crisis and psychosocial support.',
    phone: '1199',
    availability: '24 hours',
    sortOrder: 4,
    active: true,
  },
];

/**
 * Fixed crisis replies (never model-generated). The Somali text is a DRAFT that
 * must be reviewed by a qualified Somali-speaking mental-health professional;
 * admins can edit both in Admin → Settings → AI configuration.
 */
export const CRISIS_MESSAGE_EN = [
  "I'm really glad you told me, and I'm concerned about your safety right now.",
  "I'm an AI and can't provide emergency help, but you deserve immediate support from a person.",
  'Please contact emergency services or the university counselling service now — the support options are on your screen. If you can, reach out to someone you trust and let them know how you are feeling.',
  "You don't have to go through this alone.",
].join('\n\n');

export const CRISIS_MESSAGE_SO = [
  'Waad ku mahadsan tahay inaad ii sheegtay. Waxaan aad uga walaacsanahay badbaadadaada hadda.',
  'Anigu waxaan ahay caawiye AI ah, mana bixin karo caawimaad degdeg ah, laakiin waxaad mudan tahay taageero degdeg ah oo qof ka timaada.',
  'Fadlan hadda la xiriir adeegyada gurmadka degdegga ah ama xafiiska la-talinta jaamacadda — xulashooyinka taageerada waxay ku yaalliin shaashaddaada. Haddii aad awooddo, la xiriir qof aad ku kalsoon tahay oo u sheeg sida aad dareemayso.',
  'Kaligaa uma baahnid inaad tan marto.',
].join('\n\n');

export const DEFAULT_SETTINGS: AdminSettings = {
  aiEnabled: true,
  aiModel: 'gemini-3.5-flash',
  aiDisclaimer:
    'UMMABot is an AI assistant that offers general wellbeing support. It is not a counsellor, doctor or emergency service and cannot diagnose or treat any condition.',
  maxMessagesPerHour: 60,
  universitySupportEmail: 'counselling@umma.ac.ke',
  universitySupportPhone: '+254 700 000 000',
  counsellingOfficeLocation: 'Student Affairs Block, Ground Floor',
  privacyContactEmail: 'privacy@umma.ac.ke',
  appVersion: '1.0.0',
  notificationsEnabled: true,
  defaultCheckinReminderTime: '19:00',
  dataRetentionDays: 365,
  crisisMessageEn: CRISIS_MESSAGE_EN,
  crisisMessageSo: CRISIS_MESSAGE_SO,
  bookingSlotMinutes: 60,
  maxActiveBookingsPerStudent: 2,
  updatedAt: new Date().toISOString(),
};
