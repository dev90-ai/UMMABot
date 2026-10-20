import type { AiPreferences, RiskLevel } from '@/types/domain';

/**
 * Offline stand-in for the Gemini-backed Edge Function, used in mock mode.
 * Mirrors the production response rules: supportive, non-diagnostic,
 * practical, and escalating towards human support as risk rises.
 */

type TopicKey = 'academic' | 'anxiety' | 'sleep' | 'loneliness' | 'relationships' | 'motivation' | 'general';

const TOPIC_RULES: [TopicKey, RegExp][] = [
  ['academic', /\b(exam|exams|study|studying|revision|assignment|deadline|cat|lecture|grades?|gpa|coursework|semester|thesis|project)\b/i],
  ['sleep', /\b(sleep|sleeping|insomnia|tired|awake|night|rest)\b/i],
  ['anxiety', /\b(anxious|anxiety|worr(y|ied|ying)|nervous|panic|overthink|scared|fear)\b/i],
  ['loneliness', /\b(lonely|loneliness|alone|isolated|no friends|left out)\b/i],
  ['relationships', /\b(relationship|partner|boyfriend|girlfriend|friend|friends|roommate|family|parents?|breakup|broke up)\b/i],
  ['motivation', /\b(motivat\w*|procrastinat\w*|lazy|can'?t start|unfocused|focus|concentrat\w*)\b/i],
];

const TOPIC_FROM_KEY: Record<string, TopicKey> = {
  academic_stress: 'academic',
  anxiety: 'anxiety',
  sleep: 'sleep',
  relationships: 'relationships',
  loneliness: 'loneliness',
  motivation: 'motivation',
};

const OPENERS: Record<TopicKey, string[]> = {
  academic: [
    "It sounds like your studies are putting a lot of pressure on you right now. That's a really common experience, especially around assessments.",
    "Academic pressure can build up quickly, and it makes sense that you're feeling it.",
  ],
  anxiety: [
    "Thank you for sharing that. Worry and anxiety can be exhausting, both mentally and physically.",
    "That sounds uncomfortable. Anxiety often shows up in both our thoughts and our bodies.",
  ],
  sleep: [
    "Sleep difficulties can affect everything — mood, focus and energy — so it's understandable that this is on your mind.",
  ],
  loneliness: [
    "Feeling lonely can be really hard, and it's more common at university than many people realise.",
  ],
  relationships: [
    "Relationships can bring a lot of support, and also a lot of stress when things aren't going well. Thank you for talking about it.",
  ],
  motivation: [
    "Low motivation is often a sign of being tired, stretched or overwhelmed — not a personal failing.",
  ],
  general: [
    "Thank you for telling me how you're feeling. I'm here to listen and help you think things through.",
    "I appreciate you sharing that with me. Let's take it one step at a time.",
  ],
};

const SUGGESTIONS: Record<TopicKey, string[]> = {
  academic: [
    'List everything that is due, then pick the single most urgent task.',
    'Break that task into a first step you can finish in 25 minutes.',
    'Schedule short breaks — focused blocks with rest tend to work better than long, unbroken sessions.',
    'If you are falling behind, your lecturer or academic advisor can often help with options.',
  ],
  anxiety: [
    'Try a few rounds of slow breathing with a longer out-breath — the 4-7-8 exercise in Wellness can guide you.',
    'Use the 5-4-3-2-1 grounding exercise to bring your attention back to the present.',
    'Write down the specific worry and ask: "Is there one small thing I can do about this today?"',
  ],
  sleep: [
    'Aim for a consistent wake-up time, even after a poor night.',
    'Set a "screens down" time about 30 minutes before bed.',
    'If you can\'t sleep after about 20 minutes, get up and do something calm in dim light.',
  ],
  loneliness: [
    'Reach out to one person this week, even with a short message.',
    'Consider a student society, study group or faith community where you can see the same people regularly.',
    'Be patient with yourself — connection often grows from small, repeated contact.',
  ],
  relationships: [
    'Notice what you need from this relationship, and whether that need is being met.',
    'If it feels safe, consider an honest, calm conversation using "I feel… when…" statements.',
    'Talking it through with a counsellor can help you work out what you want to do next.',
  ],
  motivation: [
    'Make the next step tiny — something that takes under ten minutes.',
    'Pair study with something you enjoy, like a favourite place or a short reward afterwards.',
    'Check the basics: sleep, food and movement all affect motivation.',
  ],
  general: [
    'Try naming what you\'re feeling as specifically as you can — it often makes feelings easier to manage.',
    'A short walk, some water and a few slow breaths can help create a little space.',
    'Journaling privately in the Wellness section can help you untangle your thoughts.',
  ],
};

const FOLLOW_UPS: Record<TopicKey, string> = {
  academic: 'What feels like the biggest pressure at the moment?',
  anxiety: 'When do you notice the worry most strongly?',
  sleep: 'What does a typical evening look like for you at the moment?',
  loneliness: 'Is there anyone at university or at home you feel comfortable reaching out to?',
  relationships: 'How has this been affecting you day to day?',
  motivation: 'What is one task you have been putting off that we could break down together?',
  general: 'Would you like to tell me a little more about what has been happening?',
};

function detectTopic(text: string, topicKey?: string | null): TopicKey {
  for (const [key, re] of TOPIC_RULES) if (re.test(text)) return key;
  if (topicKey && TOPIC_FROM_KEY[topicKey]) return TOPIC_FROM_KEY[topicKey];
  return 'general';
}

const pick = <T,>(arr: T[], seed: number) => arr[seed % arr.length];

export function generateMockReply(params: {
  text: string;
  topic?: string | null;
  risk: RiskLevel;
  prefs: AiPreferences;
  turn: number;
  firstName?: string;
}): string {
  const { text, topic, risk, prefs, turn } = params;

  if (risk === 3) {
    return [
      "I'm really glad you told me, and I'm concerned about your safety right now.",
      "I'm an AI and can't provide emergency help, but you deserve immediate support from a person.",
      'Please contact emergency services or the university counselling service now — the support options are on your screen. If you can, reach out to someone you trust and let them know how you are feeling.',
      "You don't have to go through this alone.",
    ].join('\n\n');
  }

  const topicKey = detectTopic(text, topic);
  const opener = pick(OPENERS[topicKey], turn);
  const count = prefs.responseLength === 'concise' ? 2 : 3;
  const suggestions = SUGGESTIONS[topicKey].slice(0, count);

  const lead =
    prefs.tone === 'gentle'
      ? 'If it helps, here are a few gentle ideas you could try:'
      : prefs.tone === 'direct'
        ? 'Here are some practical steps:'
        : 'A few things that might help:';

  const parts = [opener, `${lead}\n${suggestions.map((s) => `• ${s}`).join('\n')}`];

  if (risk === 2) {
    parts.push(
      "What you're describing sounds really heavy, and it may help to speak with a university counsellor. They can offer support that goes beyond what I can provide. You can request a confidential session at any time using the button below.",
    );
  }

  parts.push(FOLLOW_UPS[topicKey]);
  return parts.join('\n\n');
}

export function suggestTitle(text: string, topic?: string | null): string {
  const topicKey = detectTopic(text, topic);
  const titles: Record<TopicKey, string> = {
    academic: 'Academic stress',
    anxiety: 'Anxiety and worry',
    sleep: 'Sleep difficulties',
    loneliness: 'Feeling lonely',
    relationships: 'Relationships',
    motivation: 'Motivation',
    general: 'How I feel',
  };
  return titles[topicKey];
}

/** In-app resources that fit each topic (mirrors the live model's suggestions). */
const TOPIC_RESOURCES: Record<TopicKey, string[]> = {
  academic: ['res-exam-stress', 'res-time-management'],
  anxiety: ['res-managing-anxiety', 'res-worry-time'],
  sleep: ['res-better-sleep'],
  loneliness: ['res-loneliness'],
  relationships: ['res-healthy-relationships'],
  motivation: ['res-procrastination'],
  general: ['res-emotions'],
};

export function suggestResources(text: string, topic?: string | null): string[] {
  return TOPIC_RESOURCES[detectTopic(text, topic)];
}

/** Offline Somali reply (DRAFT wording — to be reviewed with the rest of the Somali content). */
export function mockSomaliReply(risk: 1 | 2): string {
  const parts = [
    'Waad ku mahadsan tahay inaad ila wadaagtay sida aad dareemayso. Waxaan halkan u joogaa inaan ku dhagaysto oo aan kaa caawiyo inaad arrimaha si fudud u eegto.',
    'Waxyaabo kaa caawin kara:\n• Qor waxa ku walwaliya, kadib dooro hal tallaabo oo yar oo aad maanta qaadi karto.\n• Neefso si tartiib ah dhowr jeer, kadib nasasho gaaban qaado.',
  ];
  if (risk === 2) parts.push('Waxa aad sheegtay waxay u muuqdaan kuwo culus. Waxaa laga yaabaa inay ku caawiso inaad la hadasho la-taliyaha jaamacadda — waxaad ballan ku samayn kartaa badhanka hoose.');
  parts.push('Ma jeclaan lahayd inaad ii sheegto wax yar oo dheeraad ah?');
  return parts.join('\n\n');
}
