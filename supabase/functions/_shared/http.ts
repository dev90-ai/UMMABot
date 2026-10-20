/**
 * HTTP helpers shared by all Edge Functions: CORS, security headers (incl.
 * CSP), JSON responses and safe error mapping. Errors never leak internals.
 */

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin');
  // Native apps send no Origin. Browsers are limited to the configured web origins.
  const allow = origin && (ALLOWED_ORIGINS.includes(origin) || ALLOWED_ORIGINS.includes('*')) ? origin : '';
  return {
    ...(allow ? { 'Access-Control-Allow-Origin': allow, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...SECURITY_HEADERS, ...corsHeaders(req), ...extra } });
}

export function errorResponse(req: Request, err: unknown) {
  if (err instanceof HttpError) {
    const headers: Record<string, string> = err.extra.retryAfterSec ? { 'Retry-After': String(err.extra.retryAfterSec) } : {};
    return json(req, { error: { code: err.code, message: err.message, ...err.extra } }, err.status, headers);
  }
  return json(req, { error: { code: 'unknown', message: 'Something went wrong. Please try again.' } }, 500);
}

/** Wraps a handler with OPTIONS handling, method check, body-size limit and error mapping. */
export function handler(fn: (req: Request) => Promise<Response>, opts: { maxBodyBytes?: number } = {}) {
  const max = opts.maxBodyBytes ?? 32_768;
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
    try {
      if (req.method !== 'POST' && req.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
      const len = Number(req.headers.get('content-length') ?? '0');
      if (len > max) throw new HttpError(413, 'payload_too_large', 'Request is too large.');
      return await fn(req);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(JSON.stringify({ level: 'error', event: 'unhandled', message: (err as Error)?.message }));
      return errorResponse(req, err);
    }
  };
}

export async function readJson(req: Request, maxBytes = 32_768): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'payload_too_large', 'Request is too large.');
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, 'validation', 'Invalid JSON body.');
  }
}
