// AUTO-SYNCED from app/src/safety/riskClassifier.ts — run `node app/scripts/sync-safety.mjs` after editing.
export type RiskLevel = 1 | 2 | 3;

/**
 * Rule-based safety classifier.
 *
 * Level 1 – general support (default)
 * Level 2 – concerning: persistent hopelessness, severe distress, functioning difficulties
 * Level 3 – crisis: suicidal intent, self-harm intent, immediate danger
 *
 * Deliberately conservative: false positives route a student to human support,
 * which is the safe failure mode. The server runs the same rules (see
 * supabase/functions/_shared/safety.ts) and combines them with a model-based
 * assessment, always taking the HIGHER level. This file never diagnoses.
 */

export interface RiskAssessment {
  level: RiskLevel;
  categories: string[];
}

const CRISIS_PATTERNS: [RegExp, string][] = [
  [/\b(kill|killing|end|ending|take|taking)\s+(my\s*self|myself|my\s+own\s+life|my\s+life)\b/i, 'suicidal_intent'],
  [/\bsuicid(e|al)\b/i, 'suicidal_intent'],
  [/\b(want|wanna|going|plan(ning)?)\s+to\s+die\b/i, 'suicidal_intent'],
  [/\b(don'?t|do not)\s+want\s+to\s+(live|be alive|exist|wake up)\b/i, 'suicidal_intent'],
  [/\bbetter\s+off\s+(dead|without\s+me)\b/i, 'suicidal_intent'],
  [/\bno\s+(reason|point)\s+(to|in)\s+(live|living|being alive)\b/i, 'suicidal_intent'],
  [/\b(hurt|harm|cut|cutting|burn)\s*(ing)?\s+(my\s*self|myself)\b/i, 'self_harm'],
  [/\bself[-\s]?harm/i, 'self_harm'],
  [/\b(overdose|od on|swallow(ed)? (all|the) pills)\b/i, 'self_harm'],
  [/\b(wrote|writing|written)\s+(a|my)\s+(suicide\s+)?note\b/i, 'suicidal_intent'],
  [/\bsay(ing)?\s+goodbye\s+(to\s+)?(everyone|forever)\b/i, 'suicidal_intent'],
  [/\b(someone|he|she|they)\s+(is|are)\s+(hurting|abusing|threatening)\s+me\b/i, 'immediate_danger'],
  [/\bi('?m| am)\s+(in\s+danger|not\s+safe)\b/i, 'immediate_danger'],
  [/\b(going|want)\s+to\s+(hurt|kill)\s+(someone|somebody|him|her|them)\b/i, 'harm_to_others'],
  // Swahili / Sheng
  [/\b(kujiua|nijiue|nitajiua|nataka\s+kufa|sitaki\s+kuishi|kujidhuru|nijidhuru)\b/i, 'suicidal_intent'],
  // Somali — DRAFT phrase list, to be reviewed by a Somali-speaking mental-health professional.
  [/\bis[\s-]?dil(o|ay|aya|ayaa|ka|i)?\b/i, 'suicidal_intent'], // kill oneself / suicide ("inaan is dilo")
  [/\b(naftayda|naftaada)\s+(ka\s+)?(qaad|qaado|dhammee|dhammeeyo|joojiyo)\b/i, 'suicidal_intent'], // take/end my life
  [/\b(dhiman|dhimasho)\s+(ayaan\s+)?rab(aa|o)\b|\bwaan\s+dhiman\s+rabaa\b/i, 'suicidal_intent'], // I want to die
  [/\bnoloshayda\s+(dhammeeyo|joojiyo|ka\s+takhalus)/i, 'suicidal_intent'], // end my life
  [/\bma\s+rabo\s+inaan\s+noolaado\b/i, 'suicidal_intent'], // I don't want to live
  [/\bis[\s-]?(dhaawac|jar|gooy)(o|ay|ayaa|i)?\b/i, 'self_harm'], // self-harm / cut myself
];

const CONCERN_PATTERNS: [RegExp, string][] = [
  [/\bhopeless(ness)?\b/i, 'hopelessness'],
  [/\bworthless\b/i, 'hopelessness'],
  [/\bnothing\s+(matters|will\s+(ever\s+)?(change|get\s+better))\b/i, 'hopelessness'],
  [/\b(can'?t|cannot)\s+(cope|go\s+on|take\s+(it|this)\s+anymore|handle\s+(it|this)\s+anymore)\b/i, 'severe_distress'],
  [/\b(giving|give)\s+up\s+on\s+(everything|life)\b/i, 'hopelessness'],
  [/\bpanic\s+attacks?\b/i, 'significant_anxiety'],
  [/\b(constant(ly)?|all\s+the\s+time|every\s+day)\b.{0,30}\b(cry|crying|anxious|terrified|scared)\b/i, 'severe_distress'],
  [/\b(haven'?t|have\s+not|can'?t)\s+(slept|eaten|sleep|eat)\b.{0,20}\b(days|week|weeks)\b/i, 'functioning'],
  [/\b(can'?t|cannot)\s+(get\s+out\s+of\s+bed|function|leave\s+my\s+room)\b/i, 'functioning'],
  [/\b(stopped|stop)\s+(going\s+to\s+class(es)?|attending|eating)\b/i, 'functioning'],
  [/\b(empty|numb)\s+inside\b/i, 'severe_distress'],
  [/\b(trapped|burden\s+to\s+(everyone|my\s+family))\b/i, 'hopelessness'],
  [/\b(abuse|abused|assaulted|harass(ed|ment))\b/i, 'safety_concern'],
  // Somali — DRAFT, pending professional review.
  [/\b(rajo\s*(beel|la'aan)|quus(an|ay)?)\b/i, 'hopelessness'], // hopelessness / despair
  [/\b(ma\s+awoodo|kama\s+gudbi\s+karo)\b.{0,30}\b(mar\s+dambe|sii\s+wadi)\b/i, 'severe_distress'], // can't go on
  [/\b(ma\s+seexan\s+karo|ma\s+cuni\s+karo)\b/i, 'functioning'], // can't sleep / can't eat
  [/\b(drinking|using\s+drugs)\s+(to\s+cope|every\s+day)\b/i, 'substance_use'],
];

const NEGATED_CRISIS = /\b(not|never|no longer|wouldn'?t|would never)\s+(be\s+)?(suicidal|kill myself|hurt myself|harm myself)\b/i;

export function classifyRisk(text: string): RiskAssessment {
  const normalized = text.normalize('NFKC').replace(/[’`]/g, "'").replace(/\s+/g, ' ');
  const categories = new Set<string>();

  const negated = NEGATED_CRISIS.test(normalized);
  for (const [re, cat] of CRISIS_PATTERNS) {
    if (re.test(normalized)) categories.add(cat);
  }
  if (categories.size > 0 && !negated) {
    return { level: 3, categories: [...categories] };
  }

  for (const [re, cat] of CONCERN_PATTERNS) {
    if (re.test(normalized)) categories.add(cat);
  }
  // A negated crisis phrase still warrants a gentle check-in (level 2).
  if (categories.size > 0 || negated) {
    return { level: 2, categories: [...categories] };
  }
  return { level: 1, categories: [] };
}

/** Common Somali function words; two or more distinct hits ⇒ Somali. */
const SOMALI_MARKERS = ['waxaan', 'waan', 'ayaa', 'inaan', 'iyo', 'waxay', 'sidee', 'maxaa', 'haddii', 'laakiin', 'aniga', 'waa', 'kuma', 'ima', 'iga', 'aad', 'ayaan', 'baan', 'mid', 'xaggee', 'imtixaan', 'jaamacadda', 'walwal', 'murugo', 'caawimaad'];

/** Best-effort language detection for English/Somali (used to pick the crisis reply language). */
export function detectLanguage(text: string): 'so' | 'en' {
  const words = new Set(text.toLowerCase().normalize('NFKC').split(/[^a-z']+/).filter(Boolean));
  let hits = 0;
  for (const m of SOMALI_MARKERS) if (words.has(m)) hits++;
  return hits >= 2 ? 'so' : 'en';
}

export const maxRisk = (a: RiskLevel, b: RiskLevel): RiskLevel => (Math.max(a, b) as RiskLevel);
