// The Veteran test: does the trained model beat Rookies?
//
// Setup: one Veteran nation against two Rookie nations, 300 matches on seeds the training never
// used, with the Veteran's seat rotating between Aurora, Ember and Nyx. A player with no skill
// wins about 1 match in 3 (33%), so that is the baseline. Run:  npm run evaluate

import { readFileSync } from 'node:fs';
import { parseVeteranModel, type AgentParams } from '../src/sim/agents';
import { playSeries } from './arena';

/** Seeds used only for this test (training uses seeds around 20,260,101 and 920,260,101). */
export const TEST_SEED = 777_000_000;
export const TEST_MATCHES = 300;

export interface Evaluation {
  matches: number;
  wins: number;
  rate: number;
  /** Half-width of the 95% confidence interval (same units as rate, 0 to 1). */
  margin: number;
}

export function evaluate(
  challenger: AgentParams | null,
  matches = TEST_MATCHES,
  baseSeed = TEST_SEED,
): Evaluation {
  const result = playSeries({ challenger, field: [null, null], baseSeed, matches });
  const margin = 1.96 * Math.sqrt((result.rate * (1 - result.rate)) / result.matches);
  return { ...result, margin };
}

export const MODEL_PATH = new URL('../public/models/veteran-agents.json', import.meta.url).pathname;

export function loadModelFromDisk(path = MODEL_PATH): AgentParams {
  const model = parseVeteranModel(JSON.parse(readFileSync(path, 'utf8')));
  if (!model) throw new Error(`${path} is not a valid Veteran model`);
  return model.params;
}

const fmt = (e: Evaluation): string =>
  `${(e.rate * 100).toFixed(1)}% (${e.wins} of ${e.matches}, 95% interval +/- ${(e.margin * 100).toFixed(1)})`;

if (process.argv[1]?.endsWith('evaluate.ts')) {
  const veteran = evaluate(loadModelFromDisk());
  const rookie = evaluate(null);
  console.log('One nation against two Rookies, 300 held-out matches, seat rotating:');
  console.log(`  Veteran: ${fmt(veteran)}`);
  console.log(`  Rookie (control, should be about 33%): ${fmt(rookie)}`);
  console.log(
    veteran.rate >= 0.5
      ? '\nPASS: Veterans win at least 50% (the agreed gate; the original spec target was 60%).'
      : '\nBELOW GATE: Veterans win less than 50%.',
  );
}
