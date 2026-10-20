// Copies the client safety classifier into the Edge Functions so both use identical rules.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/safety/riskClassifier.ts', import.meta.url), 'utf8');
const out =
  '// AUTO-SYNCED from app/src/safety/riskClassifier.ts — run `node app/scripts/sync-safety.mjs` after editing.\n' +
  src.replace("import type { RiskLevel } from '@/types/domain';", 'export type RiskLevel = 1 | 2 | 3;');
writeFileSync(new URL('../../supabase/functions/_shared/safety.ts', import.meta.url), out);
console.log('synced safety.ts');
