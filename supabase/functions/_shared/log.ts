/**
 * Structured JSON logs (visible in Supabase → Edge Functions → Logs and any
 * attached log drain). Never pass message content or personal data.
 */
type Level = 'info' | 'warn' | 'error';

export function log(level: Level, event: string, data: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...data });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
