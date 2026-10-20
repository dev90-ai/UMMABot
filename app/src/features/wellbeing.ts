import { MOOD_LABEL } from '@/data/labels';
import { addDays, startOfDay } from '@/lib/dates';
import type { MoodEntry, MoodLevel, WellnessCheckin } from '@/types/domain';

export type WellbeingStatus = 'Good' | 'Moderate' | 'Needs attention' | 'Not enough data';

export interface WellbeingSummary {
  status: WellbeingStatus;
  entries: number;
  moodAvg: number | null;
  stressAvg: number | null;
  sleepAvg: number | null;
  moodLabel: string;
  stressLabel: string;
  sleepLabel: string;
  todayEntry: MoodEntry | null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function moodWord(v: number | null) {
  if (v == null) return '—';
  return MOOD_LABEL[Math.min(5, Math.max(1, Math.round(v))) as MoodLevel];
}

export function stressWord(v: number | null) {
  if (v == null) return '—';
  if (v < 2) return 'Low';
  if (v < 3.5) return 'Moderate';
  return 'High';
}

export function sleepWord(v: number | null) {
  if (v == null) return '—';
  if (v >= 3.8) return 'Good';
  if (v >= 2.8) return 'Okay';
  return 'Needs attention';
}

/** Personal, non-clinical summary of the last `days` days of entries. */
export function summarize(moods: MoodEntry[], days = 7, checkins: WellnessCheckin[] = []): WellbeingSummary {
  const since = startOfDay(addDays(new Date(), -days + 1)).toISOString();
  const recent = moods.filter((m) => m.createdAt >= since);
  const moodAvg = avg(recent.map((m) => m.mood));
  const stressAvg = avg(recent.flatMap((m) => (m.stress ? [m.stress] : [])));
  const sleepAvg = avg(recent.flatMap((m) => (m.sleepQuality ? [m.sleepQuality] : [])));
  const today = startOfDay().toISOString();
  const todayEntry = [...moods].reverse().find((m) => m.createdAt >= today) ?? null;

  const latestCheckin = checkins.find((c) => c.createdAt >= since);
  let status: WellbeingStatus = 'Not enough data';
  if (moodAvg != null) {
    status = moodAvg >= 3.6 && (stressAvg ?? 0) < 3.5 ? 'Good' : moodAvg >= 2.6 ? 'Moderate' : 'Needs attention';
    if (latestCheckin?.band === 'attention' && status === 'Good') status = 'Moderate';
    if (latestCheckin?.band === 'attention' && moodAvg < 3) status = 'Needs attention';
  }

  return {
    status,
    entries: recent.length,
    moodAvg,
    stressAvg,
    sleepAvg,
    moodLabel: moodWord(moodAvg),
    stressLabel: stressWord(stressAvg),
    sleepLabel: sleepWord(sleepAvg),
    todayEntry,
  };
}

export interface Recommendation {
  title: string;
  body: string;
  exerciseId: string;
  cta: string;
}

/** Simple rule-based daily recommendation (not personalised by AI). */
export function recommend(summary: WellbeingSummary, latest?: WellnessCheckin): Recommendation {
  if (latest?.type === 'sleep' || summary.sleepLabel === 'Needs attention') {
    return {
      title: 'Prepare for restful sleep',
      body: 'Your recent entries suggest sleep has been difficult. Try a calm wind-down routine this evening.',
      exerciseId: 'ex-sleep-wind-down',
      cta: 'Start wind-down',
    };
  }
  if (latest?.type === 'academic' || summary.stressLabel === 'High') {
    return {
      title: 'Take a short break',
      body: 'Study pressure builds up. A two-minute breathing exercise can help you reset before your next task.',
      exerciseId: 'ex-breathing-box',
      cta: 'Start exercise',
    };
  }
  if (latest?.type === 'anxiety') {
    return {
      title: 'Ground yourself in the present',
      body: 'When worry pulls your attention forward, your senses can bring it back. Try the 5-4-3-2-1 exercise.',
      exerciseId: 'ex-grounding-54321',
      cta: 'Start grounding',
    };
  }
  const day = new Date().getDay();
  const rotation: Recommendation[] = [
    { title: 'A three-minute pause', body: 'A short mindful pause between classes can make the rest of the day feel more manageable.', exerciseId: 'ex-mindful-pause', cta: 'Start exercise' },
    { title: 'Take a short break', body: 'Take a short break and complete a guided breathing exercise.', exerciseId: 'ex-breathing-box', cta: 'Start exercise' },
    { title: 'Reflect on your day', body: 'Writing a few lines can help you notice what is going well and what needs attention.', exerciseId: 'ex-journal', cta: 'Open journal' },
  ];
  return rotation[day % rotation.length];
}
