/**
 *   npx deno test --allow-env supabase/functions/tests/
 */
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';

import { AI_LIMIT_MESSAGE, generateReply, systemPrompt, moderateText } from '../_shared/gemini.ts';
import { classifyRisk } from '../_shared/safety.ts';

Deno.test('safety: everyday stress is level 1', () => {
  assertEquals(classifyRisk('I have exams next week and I am struggling to organise my time').level, 1);
  assertEquals(classifyRisk('my essay deadline is killing me').level, 1);
});

Deno.test('safety: concerning language is level 2', () => {
  assertEquals(classifyRisk('I feel hopeless and nothing will ever get better').level, 2);
  assertEquals(classifyRisk("I can't cope with this anymore").level, 2);
  assertEquals(classifyRisk("I'm not suicidal, just exhausted").level, 2);
});

Deno.test('safety: crisis language is level 3 (English and Swahili)', () => {
  for (const t of ['I want to kill myself', 'everyone is better off without me', 'I have been cutting myself', 'nataka kufa', 'I want to end my life tonight']) {
    assertEquals(classifyRisk(t).level, 3, t);
  }
});

Deno.test('prompt: never claims to be a clinician and requests JSON', () => {
  const p = systemPrompt({ tone: 'gentle', responseLength: 'concise', usePersonalization: true }, 'Amina');
  assert(p.includes('NOT a counsellor'));
  assert(p.includes('Never diagnose'));
  assert(p.includes('Amina'));
  assert(!systemPrompt({ usePersonalization: false }, 'Amina').includes('Amina'));
});

function stubFetch(responses: Array<() => Response>) {
  const calls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    calls.push(String(input));
    const next = responses.shift();
    if (!next) throw new Error('unexpected fetch');
    return Promise.resolve(next());
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 });
const candidate = (text: string, finishReason = 'STOP') => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }] });
const args = { model: 'gemini-3.5-flash', prefs: {}, firstName: null, history: [], message: 'hello' };

Deno.test('gemini: parses structured reply and risk', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([ok(candidate(JSON.stringify({ reply: 'Try a short break.', risk_level: 2 })))]);
  try {
    const r = await generateReply(args);
    assertEquals(r.reply, 'Try a short break.');
    assertEquals(r.risk, 2);
    assertEquals(r.blocked, false);
  } finally {
    s.restore();
  }
});

Deno.test('gemini: falls back to the alias model on 404', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([() => new Response('{}', { status: 404 }), ok(candidate(JSON.stringify({ reply: 'Hi', risk_level: 1 })))]);
  try {
    const r = await generateReply(args);
    assertEquals(r.modelUsed, 'gemini-flash-latest');
    assert(s.calls[1].includes('gemini-flash-latest'));
  } finally {
    s.restore();
  }
});

Deno.test('gemini: safety block is reported as blocked with elevated risk', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([ok({ promptFeedback: { blockReason: 'SAFETY' } })]);
  try {
    const r = await generateReply(args);
    assertEquals(r.blocked, true);
    assertEquals(r.risk, 2);
  } finally {
    s.restore();
  }
});

Deno.test('gemini: malformed JSON never reaches the student', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([ok(candidate('not json'))]);
  try {
    const r = await generateReply(args);
    assertEquals(r.blocked, true);
  } finally {
    s.restore();
  }
});

Deno.test('gemini: an upstream hiccup becomes a calm in-chat retry reply, not an error', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const boom = () => new Response('boom', { status: 500 });
  const s = stubFetch([boom, boom, boom]);
  try {
    const r = await generateReply(args);
    assertEquals(r.blocked, true);
    assertEquals(r.blockReason, 'invalid');
    assertEquals(r.risk, 1);
    assertEquals(s.calls.length, 3);
    assert(s.calls[2].includes('gemini-flash-latest'));
  } finally {
    s.restore();
  }
});

Deno.test('gemini: a transient overload is retried on the same model', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([() => new Response('{}', { status: 503 }), ok(candidate(JSON.stringify({ reply: 'Hello again', risk_level: 1 })))]);
  try {
    const r = await generateReply(args);
    assertEquals(r.reply, 'Hello again');
    assertEquals(r.modelUsed, 'gemini-3.5-flash');
    assertEquals(s.calls.length, 2);
  } finally {
    s.restore();
  }
});

Deno.test('moderation: a rate-limited check falls back instead of holding a safe post', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const busy = () => new Response('{}', { status: 429 });
  const s = stubFetch([busy, busy, ok(candidate(JSON.stringify({ allowed: true, categories: [] })))]);
  try {
    const m = await moderateText('gemini-3.5-flash', 'Short walks between study blocks helped me.');
    assertEquals(m.allowed, true);
  } finally {
    s.restore();
  }
});

Deno.test('gemini: a truncated (MAX_TOKENS) reply is a technical failure, not a risk signal', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const s = stubFetch([ok(candidate('{"reply": "Try a short', 'MAX_TOKENS'))]);
  try {
    const r = await generateReply(args);
    assertEquals(r.blocked, true);
    assertEquals(r.blockReason, 'invalid');
    assertEquals(r.risk, 1);
  } finally {
    s.restore();
  }
});

Deno.test('gemini: an exhausted quota gives a clear daily-limit message', async () => {
  Deno.env.set('GEMINI_API_KEY', 'test');
  const busy = () => new Response('{}', { status: 429 });
  const s = stubFetch([busy, busy, busy]);
  try {
    await assertRejects(() => generateReply(args), Error, "today's AI limit");
    assert(AI_LIMIT_MESSAGE.includes('book a counsellor'));
  } finally {
    s.restore();
  }
});
