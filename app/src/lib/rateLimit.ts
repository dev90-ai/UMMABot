import { AppError } from './errors';

/**
 * Client-side sliding-window rate limiter. This is a UX guard that stops
 * accidental floods (double taps, retry loops); the authoritative limits are
 * enforced server-side in Postgres (`check_rate_limit`) and Edge Functions.
 */
interface Rule {
  limit: number;
  windowMs: number;
}

export const RATE_RULES = {
  login: { limit: 5, windowMs: 5 * 60_000 },
  register: { limit: 3, windowMs: 10 * 60_000 },
  passwordReset: { limit: 3, windowMs: 15 * 60_000 },
  chat: { limit: 10, windowMs: 60_000 },
  counsellingRequest: { limit: 3, windowMs: 60 * 60_000 },
  report: { limit: 10, windowMs: 60 * 60_000 },
  write: { limit: 30, windowMs: 60_000 },
} satisfies Record<string, Rule>;

export type RateKey = keyof typeof RATE_RULES;

const hits = new Map<string, number[]>();

export function checkRateLimit(key: RateKey, scope = 'global'): void {
  const rule = RATE_RULES[key];
  const bucket = `${key}:${scope}`;
  const now = Date.now();
  const recent = (hits.get(bucket) ?? []).filter((t) => now - t < rule.windowMs);
  if (recent.length >= rule.limit) {
    const retryAfterSec = Math.ceil((rule.windowMs - (now - recent[0])) / 1000);
    hits.set(bucket, recent);
    throw new AppError(
      'rate_limited',
      retryAfterSec > 90
        ? `Too many attempts. Please wait about ${Math.ceil(retryAfterSec / 60)} minutes and try again.`
        : `You're going a little fast. Please wait ${retryAfterSec} seconds and try again.`,
      { retryAfterSec },
    );
  }
  recent.push(now);
  hits.set(bucket, recent);
}

export function resetRateLimit(key: RateKey, scope = 'global') {
  hits.delete(`${key}:${scope}`);
}
