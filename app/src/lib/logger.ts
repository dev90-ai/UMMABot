/**
 * Structured, privacy-preserving logger.
 * - Never logs message content, notes, journal text or passwords: callers pass
 *   metadata only, and known sensitive keys are redacted defensively.
 * - Keeps a small in-memory ring buffer (viewable in Admin → Settings → Diagnostics).
 * - Warnings and errors are forwarded to a remote sink when one is registered
 *   (the Supabase adapter registers the `client-log` Edge Function).
 */
type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogRecord {
  level: Level;
  event: string;
  data?: Record<string, unknown>;
  at: string;
}

const SENSITIVE_KEYS = /pass|token|secret|content|message|note|body|journal|details|email|phone|name/i;
const BUFFER_SIZE = 200;
const buffer: LogRecord[] = [];
let remoteSink: ((records: LogRecord[]) => Promise<void>) | null = null;
let pending: LogRecord[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function redact(data?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!data) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (SENSITIVE_KEYS.test(k)) out[k] = '[redacted]';
    else if (v instanceof Error) out[k] = { name: v.name, message: v.message.slice(0, 200) };
    else if (typeof v === 'string') out[k] = v.slice(0, 200);
    else out[k] = v;
  }
  return out;
}

function scheduleFlush() {
  if (!remoteSink || flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    const batch = pending.splice(0, 20);
    if (!batch.length || !remoteSink) return;
    try {
      await remoteSink(batch);
    } catch {
      // Never let logging failures affect the user.
    }
  }, 2000);
}

function write(level: Level, event: string, data?: Record<string, unknown>) {
  const record: LogRecord = { level, event, data: redact(data), at: new Date().toISOString() };
  buffer.push(record);
  if (buffer.length > BUFFER_SIZE) buffer.shift();
  if (__DEV__) {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    fn(`[${level}] ${event}`, record.data ?? '');
  }
  if (level === 'warn' || level === 'error') {
    pending.push(record);
    scheduleFlush();
  }
}

export const logger = {
  debug: (event: string, data?: Record<string, unknown>) => __DEV__ && write('debug', event, data),
  info: (event: string, data?: Record<string, unknown>) => write('info', event, data),
  warn: (event: string, data?: Record<string, unknown>) => write('warn', event, data),
  error: (event: string, data?: Record<string, unknown>) => write('error', event, data),
  recent: () => [...buffer].reverse(),
  setRemoteSink: (sink: typeof remoteSink) => {
    remoteSink = sink;
  },
};
