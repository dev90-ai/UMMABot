const DAY = 86_400_000;

export function startOfDay(d: Date = new Date()): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

export function toLocalDateString(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function isSameDay(a: Date, b: Date) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const asDate = (v: string | Date) => (typeof v === 'string' ? new Date(v) : v);

export function formatLongDate(d: Date = new Date()) {
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

export function formatDate(v: string | Date) {
  const d = asDate(v);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(v: string | Date) {
  const d = asDate(v);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatTime(v: string | Date) {
  const d = asDate(v);
  const h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${m} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function formatDateTime(v: string | Date) {
  return `${formatShortDate(v)} · ${formatTime(v)}`;
}

/** "Today", "Yesterday", a weekday within the last week, otherwise a date. */
export function formatRelativeDay(v: string | Date) {
  const d = asDate(v);
  const diff = Math.round((startOfDay().getTime() - startOfDay(d).getTime()) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  return formatDate(d);
}

/** Chat-style timestamp: time for today, otherwise relative day. */
export function formatMessageTime(v: string | Date) {
  const d = asDate(v);
  return isSameDay(d, new Date()) ? formatTime(d) : `${formatRelativeDay(d)}, ${formatTime(d)}`;
}

export function weekdayShort(d: Date) {
  return WEEKDAYS[d.getDay()].slice(0, 3);
}

export function monthShort(d: Date) {
  return MONTHS[d.getMonth()];
}

export function greeting(d: Date = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export { DAY };

/** Human countdown to a future time, e.g. "in 5 days", "tomorrow", "in 3 h", "now". */
export function countdown(v: string | Date): { label: string; days: number; past: boolean } {
  const d = asDate(v);
  const ms = d.getTime() - Date.now();
  if (ms <= 0) return { label: 'started', days: 0, past: true };
  const days = Math.round((startOfDay(d).getTime() - startOfDay().getTime()) / DAY);
  if (days === 0) {
    const h = Math.floor(ms / 3_600_000);
    return { label: h >= 1 ? `in ${h} h` : `in ${Math.max(1, Math.round(ms / 60_000))} min`, days: 0, past: false };
  }
  if (days === 1) return { label: 'tomorrow', days: 1, past: false };
  return { label: `in ${days} days`, days, past: false };
}
