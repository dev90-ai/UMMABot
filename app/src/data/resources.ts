import type { Resource, ResourceCategory } from '@/types/domain';

export const RESOURCE_CATEGORIES: { key: ResourceCategory; label: string; icon: string }[] = [
  { key: 'mental_health', label: 'Mental Health', icon: 'heart' },
  { key: 'academic_stress', label: 'Academic Stress', icon: 'book' },
  { key: 'anxiety', label: 'Anxiety', icon: 'wind' },
  { key: 'sleep', label: 'Sleep', icon: 'moon' },
  { key: 'relationships', label: 'Relationships', icon: 'users' },
  { key: 'emotional_wellbeing', label: 'Emotional Wellbeing', icon: 'sun' },
  { key: 'study_life_balance', label: 'Study-Life Balance', icon: 'sliders' },
  { key: 'self_care', label: 'Self-Care', icon: 'feather' },
  { key: 'counselling', label: 'Counselling', icon: 'message-square' },
  { key: 'emergency_support', label: 'Emergency Support', icon: 'life-buoy' },
];

export const CATEGORY_LABEL = Object.fromEntries(RESOURCE_CATEGORIES.map((c) => [c.key, c.label])) as Record<
  ResourceCategory,
  string
>;
export const CATEGORY_ICON = Object.fromEntries(RESOURCE_CATEGORIES.map((c) => [c.key, c.icon])) as Record<
  ResourceCategory,
  string
>;

const now = new Date().toISOString();
const base = { status: 'published' as const, updatedAt: now, isDemo: true };

export const SEED_RESOURCES: Resource[] = [
  {
    ...base,
    id: 'res-understanding-wellbeing',
    category: 'mental_health',
    title: 'Understanding mental wellbeing',
    summary: 'What mental wellbeing means, and why it changes over time.',
    readMinutes: 4,
    views: 412,
    body: `Mental wellbeing describes how you are thinking, feeling and coping with everyday life. Like physical health, it moves along a range — most people have periods where they feel well and periods where things are harder.

University brings many changes at once: new routines, academic pressure, finances, relationships and often living away from home. It is common for these changes to affect mood, sleep and concentration.

Noticing early signs — such as withdrawing from friends, sleeping much more or less than usual, or losing interest in things you enjoy — gives you the chance to respond early with small changes and support.

Looking after your wellbeing is not about feeling positive all the time. It is about having ways to cope, people to turn to, and knowing when to ask for more help.`,
    recommendedActions: [
      'Complete a general wellbeing check-in to reflect on the past two weeks.',
      'Identify one person you can talk to when things get difficult.',
      'Choose one daily habit that supports you, such as a short walk.',
    ],
    relatedIds: ['res-when-to-seek-help', 'res-self-care-basics'],
  },
  {
    ...base,
    id: 'res-when-to-seek-help',
    category: 'mental_health',
    title: 'When to seek professional support',
    summary: 'Signs that it may be time to talk to a counsellor or health professional.',
    readMinutes: 3,
    views: 288,
    body: `Self-help tools and supportive conversations are valuable, but they are not a substitute for professional care. Reaching out early is a sign of strength, not weakness.

Consider speaking with a university counsellor if difficult feelings have lasted for more than two weeks, are getting worse, or are making it hard to attend classes, study, sleep, eat or look after yourself.

Seek help immediately if you have thoughts of harming yourself or ending your life, if you feel unsafe, or if someone else is putting you in danger. Use the Emergency Support options in this app or contact emergency services.

Counselling at UMMA University is confidential within professional and legal limits. A counsellor will explain how your information is handled at your first session.`,
    recommendedActions: [
      'Request a counselling appointment from the Profile or Home screen.',
      'Save the emergency support contacts in your phone.',
      'Tell someone you trust how you have been feeling.',
    ],
    relatedIds: ['res-counselling-what-to-expect', 'res-crisis-support'],
  },
  {
    ...base,
    id: 'res-exam-stress',
    category: 'academic_stress',
    title: 'Managing exam stress',
    summary: 'Practical strategies for the weeks and days before exams.',
    readMinutes: 5,
    views: 634,
    body: `Some stress before exams is normal and can even help you focus. It becomes a problem when it stops you from studying effectively, sleeping or eating well.

Start by making a realistic revision plan. List each exam, the topics it covers and the days you have available. Spread topics across the days and include rest time — a plan without breaks is unlikely to last.

Study in focused blocks of 25–50 minutes followed by short breaks. Active methods such as practice questions, explaining a topic aloud or making summary sheets are more effective than re-reading notes.

Protect your sleep. Memory consolidation happens during sleep, so late-night cramming often costs more than it gains.

On the exam day, eat something, arrive early, and use a slow breathing exercise if you feel nerves rising. Read each question carefully and start with one you feel confident about.`,
    recommendedActions: [
      'Create a revision timetable that includes breaks and rest days.',
      'Try the Pre-exam calm exercise before your next assessment.',
      'Talk to your lecturer or academic advisor early if you are falling behind.',
    ],
    relatedIds: ['res-time-management', 'res-procrastination'],
  },
  {
    ...base,
    id: 'res-procrastination',
    category: 'academic_stress',
    title: 'Getting unstuck: procrastination',
    summary: 'Why we avoid tasks and how to take the first step.',
    readMinutes: 4,
    views: 359,
    body: `Procrastination is rarely about laziness. More often it is a way of avoiding uncomfortable feelings — worry about doing badly, uncertainty about where to start, or feeling overwhelmed by the size of a task.

Make the first step tiny. Instead of "write the essay", try "open the document and write three bullet points". Starting reduces anxiety more than waiting does.

Use a timer. Commit to just 10 minutes; you can stop afterwards. Often momentum carries you further.

Notice self-critical thoughts and respond as you would to a friend. Harsh self-talk tends to increase avoidance.`,
    recommendedActions: [
      'Use the Study session reset exercise to pick one next step.',
      'Remove one distraction before starting a study block.',
    ],
    relatedIds: ['res-exam-stress', 'res-time-management'],
  },
  {
    ...base,
    id: 'res-managing-anxiety',
    category: 'anxiety',
    title: 'Understanding and managing anxiety',
    summary: 'How anxiety affects the body and mind, and practical ways to respond.',
    readMinutes: 5,
    views: 521,
    body: `Anxiety is the body's natural response to perceived threat. It can show up as a racing heart, tense muscles, shallow breathing, restlessness, or a mind that keeps jumping to worst-case outcomes.

Slow breathing — especially with a longer out-breath — signals safety to the nervous system and can reduce physical symptoms within a few minutes.

Grounding techniques, such as the 5-4-3-2-1 exercise, help bring attention back to the present when worry pulls you into the future.

Avoiding situations that cause anxiety brings short-term relief but can make anxiety stronger over time. Gradually and gently facing manageable situations helps build confidence.

If anxiety is frequent, intense, or stopping you from attending classes or doing daily activities, a counsellor can help you develop a personalised plan.`,
    recommendedActions: [
      'Practise 4-7-8 breathing once a day, even when calm.',
      'Use the grounding exercise when worry feels overwhelming.',
      'Complete the anxiety and worry check-in.',
    ],
    relatedIds: ['res-worry-time', 'res-when-to-seek-help'],
  },
  {
    ...base,
    id: 'res-worry-time',
    category: 'anxiety',
    title: 'Scheduling "worry time"',
    summary: 'A structured technique to stop worries taking over your whole day.',
    readMinutes: 3,
    views: 197,
    body: `Worry time is a technique where you set aside 15 minutes at the same time each day to deliberately think about your worries.

When a worry appears outside that time, briefly write it down and remind yourself you will come back to it later. Then return your attention to what you were doing.

During worry time, look at your list. For each worry, ask: is this something I can act on? If yes, write one small action. If not, practise letting it go.

Avoid scheduling worry time close to bedtime.`,
    recommendedActions: ['Choose a fixed 15-minute worry time today.', 'Keep a worry list in your journal.'],
    relatedIds: ['res-managing-anxiety'],
  },
  {
    ...base,
    id: 'res-better-sleep',
    category: 'sleep',
    title: 'Sleep habits for students',
    summary: 'Simple, evidence-informed habits that support better sleep.',
    readMinutes: 4,
    views: 468,
    body: `Irregular schedules, late-night studying and screen use can disrupt sleep for many students.

Keep a consistent wake-up time, including at weekends. This is one of the most effective ways to steady your body clock.

Limit caffeine after early afternoon, and avoid heavy meals close to bedtime.

Use your bed mainly for sleep — studying in bed can train your mind to stay alert there.

If you cannot fall asleep after around 20 minutes, get up and do something calm in dim light until you feel sleepy.

If sleep problems persist for several weeks or affect your daily functioning, speak to a counsellor or the university health service.`,
    recommendedActions: [
      'Set a consistent wake time for the next seven days.',
      'Try the Evening wind-down routine tonight.',
      'Complete the sleep check-in.',
    ],
    relatedIds: ['res-self-care-basics'],
  },
  {
    ...base,
    id: 'res-healthy-relationships',
    category: 'relationships',
    title: 'Healthy relationships',
    summary: 'Recognising respect, boundaries and warning signs in relationships.',
    readMinutes: 4,
    views: 233,
    body: `Healthy relationships — with friends, partners, family or roommates — are built on respect, trust, honesty and the freedom to be yourself.

Healthy boundaries mean you can say no, spend time apart and make your own choices without fear of punishment.

Warning signs include controlling behaviour, constant checking of your phone or location, pressure to isolate from friends, threats, or any form of physical, sexual or emotional abuse.

If you feel unsafe in a relationship, you deserve support. University counsellors and campus security can help confidentially.`,
    recommendedActions: [
      'Reflect on one relationship that supports you well.',
      'Talk to a counsellor if a relationship is causing you distress.',
    ],
    relatedIds: ['res-loneliness', 'res-crisis-support'],
  },
  {
    ...base,
    id: 'res-loneliness',
    category: 'relationships',
    title: 'Coping with loneliness at university',
    summary: 'Loneliness is common, especially in new environments. Small steps help.',
    readMinutes: 3,
    views: 301,
    body: `Many students feel lonely at some point, even when surrounded by people. It does not mean something is wrong with you.

Connection often grows from small, repeated contact: sitting with the same classmates, joining a club, study group or faith community, or volunteering.

Reach out to one person this week — a message to an old friend or an invitation to study together.

If loneliness is persistent and affecting your mood, a counsellor can help you explore it.`,
    recommendedActions: ['Join one student society or study group.', 'Send a message to someone you have not spoken to in a while.'],
    relatedIds: ['res-healthy-relationships', 'res-emotions'],
  },
  {
    ...base,
    id: 'res-emotions',
    category: 'emotional_wellbeing',
    title: 'Naming and working with emotions',
    summary: 'Why putting feelings into words helps — and how to do it.',
    readMinutes: 3,
    views: 176,
    body: `Labelling an emotion — "I feel disappointed" rather than "I feel bad" — can reduce its intensity and make it easier to choose a response.

All emotions carry information. Anger may signal that a boundary was crossed; sadness may signal loss; anxiety may signal something important is at stake.

Try a quick check: What am I feeling? Where do I feel it in my body? What do I need right now?

Journaling, talking with someone you trust, movement and creative activities are helpful ways of processing emotions.`,
    recommendedActions: ['Log your mood today with a short note.', 'Try a reflective journaling session.'],
    relatedIds: ['res-understanding-wellbeing', 'res-self-care-basics'],
  },
  {
    ...base,
    id: 'res-time-management',
    category: 'study_life_balance',
    title: 'Balancing study, work and rest',
    summary: 'Planning your week so that rest is part of the plan, not an afterthought.',
    readMinutes: 4,
    views: 389,
    body: `Many students juggle classes, assignments, part-time work, family responsibilities and personal commitments.

Plan your week in advance. Block in fixed commitments first, then study blocks, then rest, meals, movement and social time.

Use the "two-minute rule": if a task takes under two minutes, do it now. For bigger tasks, schedule them.

Rest is not a reward to earn — it is what makes sustained effort possible.

If your workload feels unmanageable, speak with your academic advisor about options.`,
    recommendedActions: ['Plan next week with at least one rest block per day.', 'Complete the study-life balance check-in.'],
    relatedIds: ['res-exam-stress', 'res-self-care-basics'],
  },
  {
    ...base,
    id: 'res-self-care-basics',
    category: 'self_care',
    title: 'Self-care foundations',
    summary: 'The everyday basics that make the biggest difference.',
    readMinutes: 3,
    views: 345,
    body: `Self-care is not indulgence. It is the set of everyday habits that help you function well: sleep, food, movement, connection and rest.

Eat regular meals and stay hydrated, especially on long study days.

Move your body most days — even a 15-minute walk between classes helps mood and focus.

Spend some time each week doing something purely because you enjoy it.

Notice your limits and say no when you need to.`,
    recommendedActions: ['Pick one self-care habit to focus on this week.', 'Schedule a short daily walk.'],
    relatedIds: ['res-better-sleep', 'res-time-management'],
  },
  {
    ...base,
    id: 'res-counselling-what-to-expect',
    category: 'counselling',
    title: 'What to expect from counselling',
    summary: 'How the UMMA University counselling service works.',
    readMinutes: 3,
    views: 264,
    body: `University counselling is a free, confidential service where you can talk with a trained professional about anything that is affecting you.

You can request an appointment through UMMABot. A counsellor will review your request and propose a time. Sessions may be in person, by phone or by video.

Your first session usually involves talking about what brought you to counselling and what you would like to get from it.

Counsellors keep information confidential within professional and legal limits — for example, they may need to act if there is a serious risk to your safety or someone else's. They will explain this at the start.`,
    recommendedActions: ['Request counselling if you would like to talk to someone.', 'Write down a few points you want to discuss.'],
    relatedIds: ['res-when-to-seek-help'],
  },
  {
    ...base,
    id: 'res-crisis-support',
    category: 'emergency_support',
    title: 'If you are in crisis',
    summary: 'What to do right now if you feel unsafe or are thinking of harming yourself.',
    readMinutes: 2,
    views: 142,
    body: `If you are in immediate danger, or think you might act on thoughts of harming yourself, contact emergency services or go to the nearest hospital emergency department now.

You can also contact the university counselling service or campus security using the Emergency Support screen in this app.

If you can, stay with or call someone you trust and tell them how you are feeling.

Remove or move away from anything you could use to harm yourself.

These feelings can pass, and support is available. You do not have to go through this alone.`,
    recommendedActions: [
      'Open Emergency Support and save the contacts in your phone.',
      'Identify a trusted person you could call.',
    ],
    relatedIds: ['res-when-to-seek-help'],
  },
];
