export type AppErrorCode =
  | 'validation'
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'network'
  | 'unavailable'
  | 'unknown';

/** User-safe error. `message` is always suitable for display. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly fieldErrors?: Record<string, string>;
  readonly retryAfterSec?: number;

  constructor(
    code: AppErrorCode,
    message: string,
    opts: { fieldErrors?: Record<string, string>; retryAfterSec?: number } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = opts.fieldErrors;
    this.retryAfterSec = opts.retryAfterSec;
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (/network|fetch failed|timed? ?out/i.test(message)) {
    return new AppError('network', 'We could not reach the server. Check your connection and try again.');
  }
  return new AppError('unknown', 'Something went wrong. Please try again.');
}

export function errorMessage(err: unknown): string {
  return toAppError(err).message;
}
