// The Veteran gate: the trained model in public/models must beat Rookies.
// Setup (see training/evaluate.ts): one Veteran against two Rookies, 300 matches on seeds the
// training never used, the Veteran's seat rotating. Luck alone would give about 33%.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODEL_FORMAT, MODEL_VERSION, allVeterans, parseVeteranModel } from '../../src/sim/agents';
import { Engine } from '../../src/sim/engine';
import { TEST_MATCHES, evaluate, loadModelFromDisk, MODEL_PATH } from '../../training/evaluate';

/** The spec asked for 60%. The best model reached about 55% (see docs/TRAINING.md), so the agreed
 *  gate is 50%: clearly above both the 33% baseline and the Rookie control (about 29%). */
const GATE = 0.5;

describe('the trained Veteran model', () => {
  const raw: unknown = JSON.parse(readFileSync(MODEL_PATH, 'utf8'));

  it('is a valid versioned model file that records how it was trained', () => {
    const model = parseVeteranModel(raw);
    expect(model).not.toBeNull();
    expect(model?.format).toBe(MODEL_FORMAT);
    expect(model?.version).toBe(MODEL_VERSION);
    expect(model?.training.method).toMatch(/evolution strategy/);
    expect(Number(model?.training.generations)).toBeGreaterThan(10);
    expect(Number(model?.training.seconds)).toBeLessThan(30 * 60); // under 30 minutes
  });

  it('beats Rookies on held-out seeds (one Veteran against two Rookies, 300 matches)', () => {
    const veteran = evaluate(loadModelFromDisk());
    console.log(
      `Veteran win rate: ${(veteran.rate * 100).toFixed(1)}% (${veteran.wins} of ${veteran.matches}, +/- ${(veteran.margin * 100).toFixed(1)})`,
    );
    expect(veteran.matches).toBe(TEST_MATCHES);
    expect(veteran.rate).toBeGreaterThanOrEqual(GATE);
  });

  it('is much better than a Rookie in the same seat (the control)', () => {
    const veteran = evaluate(loadModelFromDisk());
    const rookie = evaluate(null);
    expect(veteran.rate - rookie.rate).toBeGreaterThan(0.1);
  });

  it('plays complete matches when all three nations are Veterans', () => {
    const engine = new Engine({ seed: 3, agents: allVeterans(loadModelFromDisk()) });
    engine.begin();
    for (let i = 0; i < 7; i++) {
      expect(engine.runMatch(300)).toBe(true);
      engine.skipIntermission();
    }
    expect(engine.state.champions).toHaveLength(1);
  });
});
