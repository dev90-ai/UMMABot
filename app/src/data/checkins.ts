import type { CheckinBand, CheckinDefinition, CheckinType } from '@/types/domain';

/**
 * Short, structured self-reflection check-ins. These are NOT clinical
 * screening instruments and never produce a diagnosis. Scores only indicate
 * how much difficulty the student reported in the past two weeks.
 */
const frequency = [
  { label: 'Not at all', value: 0 },
  { label: 'Several days', value: 1 },
  { label: 'More than half the days', value: 2 },
  { label: 'Nearly every day', value: 3 },
];

const agreement = [
  { label: 'Strongly agree', value: 0 },
  { label: 'Agree', value: 1 },
  { label: 'Disagree', value: 2 },
  { label: 'Strongly disagree', value: 3 },
];

export const CHECKINS: CheckinDefinition[] = [
  {
    type: 'general',
    title: 'General wellbeing',
    description: 'A quick look at how you have been feeling overall.',
    durationMin: 2,
    icon: 'activity',
    questions: [
      { id: 'g1', text: 'Over the past two weeks, how often have you felt low or down?', options: frequency },
      { id: 'g2', text: 'How often have you had little interest in things you usually enjoy?', options: frequency },
      { id: 'g3', text: 'How often have you felt tired or had little energy?', options: frequency },
      { id: 'g4', text: 'I have felt able to handle day-to-day responsibilities.', options: agreement },
      { id: 'g5', text: 'I have people I can talk to when things get difficult.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-breathing-box', 'ex-journal'],
    recommendedResourceIds: ['res-understanding-wellbeing', 'res-self-care-basics'],
  },
  {
    type: 'academic',
    title: 'Academic stress',
    description: 'Exams, deadlines and workload pressure.',
    durationMin: 2,
    icon: 'book',
    questions: [
      { id: 'a1', text: 'How often have you felt overwhelmed by coursework or deadlines?', options: frequency },
      { id: 'a2', text: 'How often has worry about grades made it hard to focus?', options: frequency },
      { id: 'a3', text: 'How often have you put off study tasks because they felt too big?', options: frequency },
      { id: 'a4', text: 'I have a realistic plan for my upcoming assessments.', options: agreement },
      { id: 'a5', text: 'I know where to get academic help if I need it.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-study-reset', 'ex-breathing-box'],
    recommendedResourceIds: ['res-exam-stress', 'res-time-management'],
  },
  {
    type: 'anxiety',
    title: 'Anxiety and worry',
    description: 'Nervousness, worry and feeling on edge.',
    durationMin: 2,
    icon: 'wind',
    questions: [
      { id: 'x1', text: 'How often have you felt nervous, anxious or on edge?', options: frequency },
      { id: 'x2', text: 'How often have you been unable to stop or control worrying?', options: frequency },
      { id: 'x3', text: 'How often have you found it hard to relax?', options: frequency },
      { id: 'x4', text: 'How often have physical signs of worry (racing heart, tension) bothered you?', options: frequency },
      { id: 'x5', text: 'I have ways of calming myself that usually help.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-grounding-54321', 'ex-breathing-478'],
    recommendedResourceIds: ['res-managing-anxiety', 'res-worry-time'],
  },
  {
    type: 'sleep',
    title: 'Sleep',
    description: 'Sleep quality, routine and rest.',
    durationMin: 2,
    icon: 'moon',
    questions: [
      { id: 's1', text: 'How often have you had trouble falling or staying asleep?', options: frequency },
      { id: 's2', text: 'How often have you woken up feeling unrested?', options: frequency },
      { id: 's3', text: 'How often have you used your phone or studied in bed late at night?', options: frequency },
      { id: 's4', text: 'I go to bed and wake up at roughly the same times.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-sleep-wind-down', 'ex-breathing-478'],
    recommendedResourceIds: ['res-better-sleep'],
  },
  {
    type: 'social',
    title: 'Social wellbeing',
    description: 'Connection, belonging and relationships.',
    durationMin: 2,
    icon: 'users',
    questions: [
      { id: 'c1', text: 'How often have you felt lonely or isolated?', options: frequency },
      { id: 'c2', text: 'How often have relationship difficulties affected your mood?', options: frequency },
      { id: 'c3', text: 'I feel a sense of belonging at the university.', options: agreement },
      { id: 'c4', text: 'I have made time to connect with people I trust.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-mindful-pause', 'ex-journal'],
    recommendedResourceIds: ['res-loneliness', 'res-healthy-relationships'],
  },
  {
    type: 'balance',
    title: 'Study-life balance',
    description: 'Balancing study, rest, work and personal life.',
    durationMin: 2,
    icon: 'sliders',
    questions: [
      { id: 'b1', text: 'How often have you skipped meals or breaks because of study or work?', options: frequency },
      { id: 'b2', text: 'How often have you felt there is no time for rest or activities you enjoy?', options: frequency },
      { id: 'b3', text: 'I have been getting some physical activity most days.', options: agreement },
      { id: 'b4', text: 'I can switch off from study when I need to.', options: agreement },
    ],
    recommendedExerciseIds: ['ex-study-reset', 'ex-mindful-pause'],
    recommendedResourceIds: ['res-time-management', 'res-self-care-basics'],
  },
];

export const getCheckin = (type: string) => CHECKINS.find((c) => c.type === type);

export function scoreCheckin(def: CheckinDefinition, answers: Record<string, number>) {
  const max = def.questions.length * 3;
  const total = def.questions.reduce((sum, q) => sum + (answers[q.id] ?? 0), 0);
  const score = Math.round((total / max) * 100);
  const band: CheckinBand = score < 34 ? 'steady' : score < 60 ? 'moderate' : 'attention';
  return { score, band };
}

export const BAND_COPY: Record<CheckinBand, { label: string; summary: string }> = {
  steady: {
    label: 'Steady',
    summary:
      'Your answers suggest you are managing fairly well in this area right now. Keep using the habits that support you, and check in again in a week or two.',
  },
  moderate: {
    label: 'Some strain',
    summary:
      'Your answers suggest you are experiencing some strain in this area. Small, consistent steps can help — try one of the recommended exercises, and consider talking it through with UMMABot or a counsellor.',
  },
  attention: {
    label: 'Needs attention',
    summary:
      'Your answers suggest this area is causing you significant difficulty at the moment. You do not have to manage it alone — speaking with a university counsellor is a good next step.',
  },
};

export const CHECKIN_TYPE_LABEL: Record<CheckinType, string> = Object.fromEntries(
  CHECKINS.map((c) => [c.type, c.title]),
) as Record<CheckinType, string>;
