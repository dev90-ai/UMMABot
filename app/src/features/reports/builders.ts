import { BAND_COPY, CHECKIN_TYPE_LABEL } from '@/data/checkins';
import { MODE_LABEL, MOOD_LABEL } from '@/data/labels';
import { addDays, formatDate, formatDateTime, toLocalDateString } from '@/lib/dates';
import { api } from '@/services/api';
import type { Profile } from '@/types/domain';
import type { Report } from './pdf';

// Structured check-ins have their own section, so they are not repeated here.
const ACTIVITY_LABEL = { exercise: 'Wellness exercises', focus: 'Focus sessions', journal: 'Journal entries' } as const;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fmt1 = (n: number | null) => (n == null ? '—' : n.toFixed(1));
const generated = () => `Generated ${formatDateTime(new Date())}`;
/** "Amina Hassan" → "Amina H." — enough for a schedule, less exposure in a shared file. */
const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

/** Student: personal wellbeing summary. Journal text, chats and mood notes are never included. */
export async function buildStudentReport(profile: Profile, days: 30 | 90): Promise<Report> {
  const since = addDays(new Date(), -days).getTime();
  const inPeriod = (iso: string) => new Date(iso).getTime() >= since;
  const [moods, checkins, activities, goals, goalCheckins, appts, exams] = await Promise.all([
    api.wellness.listMoods(days),
    api.wellness.listCheckins(),
    api.wellness.listActivities(days),
    api.wellness.listGoals(),
    api.wellness.listGoalCheckins(days),
    api.counselling.listMyAppointments(),
    api.wellness.listExams(),
  ]);
  const periodCheckins = checkins.filter((c) => inPeriod(c.createdAt));
  const meanMood = avg(moods.map((m) => m.mood));
  const focusMin = activities.filter((a) => a.kind === 'focus').reduce((s, a) => s + a.durationMin, 0);

  // Weekly mood (Monday-start weeks), oldest first.
  const weeks = new Map<string, number[]>();
  for (const m of moods) {
    const d = new Date(m.createdAt);
    const monday = addDays(d, -((d.getDay() + 6) % 7));
    const key = toLocalDateString(monday);
    weeks.set(key, [...(weeks.get(key) ?? []), m.mood]);
  }
  const weekRows = [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([wk, xs]) => [formatDate(wk), String(xs.length), fmt1(avg(xs)), MOOD_LABEL[Math.round(avg(xs)!) as 1 | 2 | 3 | 4 | 5]]);

  const now = Date.now();
  return {
    title: 'My wellbeing report',
    subtitle: `${profile.fullName}${profile.studentId ? ` · ${profile.studentId}` : ''} · Last ${days} days`,
    sections: [
      {
        heading: 'Summary',
        blocks: [
          {
            kind: 'metrics',
            items: [
              { label: 'Mood check-ins', value: String(moods.length) },
              { label: 'Average mood (1–5)', value: meanMood == null ? '—' : `${fmt1(meanMood)} · ${MOOD_LABEL[Math.round(meanMood) as 1 | 2 | 3 | 4 | 5]}` },
              { label: 'Average stress (1–5)', value: fmt1(avg(moods.flatMap((m) => (m.stress ? [m.stress] : [])))) },
              { label: 'Average sleep quality (1–5)', value: fmt1(avg(moods.flatMap((m) => (m.sleepQuality ? [m.sleepQuality] : [])))) },
              { label: 'Wellness activities', value: String(activities.length) },
              { label: 'Focus time', value: `${focusMin} min` },
              { label: 'Structured check-ins', value: String(periodCheckins.length) },
              { label: 'Counselling sessions', value: String(appts.filter((a) => inPeriod(a.startsAt) && a.status === 'completed').length) },
            ],
          },
        ],
      },
      {
        heading: 'Mood',
        blocks: [
          { kind: 'bars', title: 'How often you felt…', data: ([5, 4, 3, 2, 1] as const).map((l) => ({ label: MOOD_LABEL[l], value: moods.filter((m) => m.mood === l).length })) },
          { kind: 'table', title: 'By week', columns: ['Week of', 'Entries', 'Average', 'Overall'], rows: weekRows, empty: 'No mood entries in this period.' },
        ],
      },
      {
        heading: 'Check-ins',
        blocks: [
          {
            kind: 'table',
            columns: ['Date', 'Check-in', 'Result'],
            rows: periodCheckins.map((c) => [formatDate(c.createdAt), CHECKIN_TYPE_LABEL[c.type], BAND_COPY[c.band].label]),
            empty: 'No structured check-ins in this period.',
          },
        ],
      },
      {
        heading: 'Activities and goals',
        blocks: [
          { kind: 'bars', title: 'Activities completed', data: (Object.keys(ACTIVITY_LABEL) as (keyof typeof ACTIVITY_LABEL)[]).map((k) => ({ label: ACTIVITY_LABEL[k], value: activities.filter((a) => a.kind === k).length })) },
          {
            kind: 'table',
            title: 'Personal goals',
            columns: ['Goal', 'Target', `Days done (${days} days)`],
            rows: goals.filter((g) => !g.archived).map((g) => [g.title, `${g.targetPerWeek}× per week`, String(goalCheckins.filter((c) => c.goalId === g.id).length)]),
            empty: 'No active goals.',
          },
        ],
      },
      {
        heading: 'Counselling and exams',
        blocks: [
          {
            kind: 'table',
            title: 'Appointments',
            columns: ['Date', 'Counsellor', 'Type', 'Status', 'Reference'],
            rows: appts
              .filter((a) => inPeriod(a.startsAt) || new Date(a.startsAt).getTime() > now)
              .map((a) => [formatDateTime(a.startsAt), a.counsellorName, MODE_LABEL[a.mode], a.status[0].toUpperCase() + a.status.slice(1), a.reference ?? '—']),
            empty: 'No appointments in this period.',
          },
          {
            kind: 'table',
            title: 'Upcoming exams',
            columns: ['Exam', 'Date', 'Venue'],
            rows: exams.filter((e) => new Date(e.examAt).getTime() > now).map((e) => [e.title, formatDateTime(e.examAt), e.location ?? '—']),
            empty: 'No upcoming exams saved.',
          },
        ],
      },
      { heading: 'About this report', blocks: [{ kind: 'note', text: 'This summary is for your own reflection or to share with a counsellor if you choose. It is not a medical assessment. Journal entries, chat conversations and mood notes are never included.' }] },
    ],
    footer: `${generated()} · UMMABot, UMMA University Counselling Services · Confidential`,
  };
}

/** Counsellor: own caseload and activity. Student names shortened. */
export async function buildCounsellorReport(profile: Profile): Promise<Report> {
  const [dash, stats, appts] = await Promise.all([api.counsellor.dashboard(), api.counsellor.stats(), api.counsellor.listAppointments()]);
  const now = Date.now();
  const upcoming = appts.filter((a) => a.status === 'scheduled' && new Date(a.startsAt).getTime() > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return {
    title: 'Counselling activity report',
    subtitle: `${profile.fullName} · ${formatDate(new Date())}`,
    sections: [
      {
        heading: 'Summary',
        blocks: [
          {
            kind: 'metrics',
            items: [
              { label: 'Pending requests', value: String(dash.pendingRequests) },
              { label: 'Assigned students', value: String(dash.assignedStudents) },
              { label: 'Upcoming this week', value: String(stats.upcomingThisWeek) },
              { label: 'Completed (30 days)', value: String(stats.completedLast30) },
              { label: 'Cancelled (30 days)', value: String(stats.cancelledLast30) },
              { label: 'On waiting list', value: String(stats.waitlistCount) },
              { label: 'Open follow-up tasks', value: String(dash.tasks.filter((t) => !t.done).length) },
            ],
          },
        ],
      },
      {
        heading: 'Trends',
        blocks: [
          { kind: 'bars', title: 'Sessions per week', data: stats.sessionsByWeek },
          { kind: 'bars', title: 'Reasons for booking (90 days)', data: stats.reasons, empty: `Shown once there are at least ${stats.minimumGroupSize} bookings (privacy).` },
        ],
      },
      {
        heading: 'Schedule',
        blocks: [
          {
            kind: 'table',
            title: 'Upcoming appointments',
            columns: ['Date', 'Student', 'Type', 'Length'],
            rows: upcoming.map((a) => [formatDateTime(a.startsAt), shortName(a.studentName), MODE_LABEL[a.mode], `${a.durationMin} min`]),
            empty: 'No upcoming appointments.',
          },
          {
            kind: 'table',
            title: 'Open follow-up tasks',
            columns: ['Task', 'Student', 'Due'],
            rows: dash.tasks.filter((t) => !t.done).map((t) => [t.title, shortName(t.studentName), formatDate(t.dueAt)]),
            empty: 'No open tasks.',
          },
        ],
      },
      { heading: 'Confidentiality', blocks: [{ kind: 'note', text: 'Contains limited student information. Store securely and share only within the counselling team. No session notes, chats or check-in answers are included.' }] },
    ],
    footer: `${generated()} · UMMABot, UMMA University Counselling Services · Confidential`,
  };
}

/** Administrator: anonymised service-wide aggregates (small groups suppressed). */
export async function buildAdminReport(): Promise<Report> {
  const s = await api.admin.stats();
  return {
    title: 'Service usage report',
    subtitle: `UMMABot · ${formatDate(new Date())} · Aggregated, anonymised data`,
    sections: [
      {
        heading: 'Overview',
        blocks: [
          {
            kind: 'metrics',
            items: [
              { label: 'Registered students', value: String(s.totalStudents) },
              { label: 'Active students (30 days)', value: String(s.activeStudents) },
              { label: 'Counsellors', value: String(s.totalCounsellors) },
              { label: 'Counselling bookings', value: String(s.counsellingRequests) },
              { label: 'Pending requests', value: String(s.pendingRequests) },
              { label: 'Completed sessions', value: String(s.completedSessions) },
              { label: 'Wellness check-ins', value: String(s.wellnessCheckins) },
              { label: 'AI conversations', value: String(s.aiConversations) },
              { label: 'Resource views', value: String(s.resourceViews) },
              { label: 'Crisis escalations', value: String(s.crisisEscalations) },
            ],
          },
        ],
      },
      {
        heading: 'Trends',
        blocks: [
          { kind: 'bars', title: 'Check-ins and mood entries, last 7 days', data: s.weeklyCheckins },
          { kind: 'bars', title: 'Counselling reasons', data: s.requestsByReason, empty: 'Suppressed — too few bookings to show without identifying students.' },
          { kind: 'bars', title: 'Mood distribution', data: s.moodDistribution, empty: 'Suppressed — too few entries.' },
        ],
      },
      {
        heading: 'Resources',
        blocks: [{ kind: 'table', title: 'Most viewed', columns: ['Resource', 'Views'], rows: s.topResources.map((r) => [r.title, String(r.views)]), empty: 'No resource views yet.' }],
      },
      {
        heading: 'Privacy',
        blocks: [{ kind: 'note', text: `All figures are aggregates. Breakdowns for groups smaller than ${s.minimumGroupSize} are suppressed. No individual student data is included.` }],
      },
    ],
    footer: `${generated()} · UMMABot administration · Internal`,
  };
}
