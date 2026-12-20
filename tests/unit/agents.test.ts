import { describe, expect, it } from 'vitest';
import {
  DEFENDER_BOUNDS,
  GENES,
  MODEL_FORMAT,
  MODEL_VERSION,
  PLANNER_BOUNDS,
  agentConfig,
  allVeterans,
  cfgFor,
  genomeFromParams,
  parseVeteranModel,
  paramsFromGenome,
  rookieGenome,
  type AgentParams,
} from '../../src/sim/agents';
import { CONFIG } from '../../src/sim/config';
import { defenseWeights } from '../../src/sim/defender';
import { Engine } from '../../src/sim/engine';
import { lateralValue } from '../../src/sim/planner';
import { makeCtx } from './helpers';

const veteranParams = (): AgentParams => ({
  planner: { temperature: 0.1, riskWeight: 2 },
  defender: { calmPatch: 3 },
  startW: { phish: 2.5, supply: 1 },
  startDw: { honeypot: 2 },
  startDocW: { hunter: 2.5 },
  startDef: { phish: 0.3 },
  startBel: { spray: 0.6 },
});

describe('agent genes', () => {
  it('every Rookie value sits inside its allowed range, so the Rookie is a valid genome', () => {
    expect(GENES.length).toBe(64);
    for (const gene of GENES) {
      expect(gene.rookie, `${gene.group}.${gene.key}`).toBeGreaterThanOrEqual(gene.min);
      expect(gene.rookie, `${gene.group}.${gene.key}`).toBeLessThanOrEqual(gene.max);
    }
  });

  it('the Rookie genome reproduces the default config exactly', () => {
    const merged = agentConfig(CONFIG, paramsFromGenome(rookieGenome()));
    for (const key of Object.keys(PLANNER_BOUNDS) as (keyof typeof PLANNER_BOUNDS)[]) {
      expect(merged.planner[key]).toBe(CONFIG.planner[key]);
    }
    for (const key of Object.keys(DEFENDER_BOUNDS) as (keyof typeof DEFENDER_BOUNDS)[]) {
      expect(merged.defender[key]).toBe(CONFIG.defender[key]);
    }
  });

  it('genome <-> params round-trips and out-of-range values are clamped', () => {
    const genome = rookieGenome().map((v, i) => (i % 2 ? v : v * 1.01));
    const back = genomeFromParams(paramsFromGenome(genome));
    back.forEach((v, i) =>
      expect(v).toBeCloseTo(Math.min(GENES[i]!.max, Math.max(GENES[i]!.min, genome[i]!)), 10),
    );
    const wild = rookieGenome().map(() => 1e9);
    const clamped = paramsFromGenome(wild);
    expect(clamped.planner.temperature).toBe(PLANNER_BOUNDS.temperature[1]);
    const tiny = paramsFromGenome(rookieGenome().map(() => -1e9));
    expect(tiny.planner.temperature).toBe(PLANNER_BOUNDS.temperature[0]);
  });

  it('agentConfig does not change the shared config', () => {
    const before = JSON.stringify(CONFIG);
    const merged = agentConfig(CONFIG, veteranParams());
    expect(merged.planner.temperature).toBe(0.1);
    expect(merged.planner.explorationRate).toBe(CONFIG.planner.explorationRate);
    expect(merged.defender.calmPatch).toBe(3);
    expect(JSON.stringify(CONFIG)).toBe(before);
  });
});

describe('Veteran nations in the engine', () => {
  it('start with their own preferences while Rookies keep the defaults', () => {
    const engine = new Engine({ seed: 5, agents: { aurora: veteranParams() } });
    const [aurora, ember] = engine.state.nations;
    expect(aurora?.w.phish).toBe(2.5);
    expect(aurora?.w.supply).toBe(1);
    expect(aurora?.dw.honeypot).toBe(2);
    expect(aurora?.docW.hunter).toBe(2.5);
    expect(ember?.w.phish).toBe(1);
    expect(ember?.w.supply).toBe(0.5);
    expect(ember?.dw.honeypot).toBe(1);
    // Starting experience: defense levels and guesses about rivals' weak spots.
    expect(aurora?.def.phish).toBe(0.3);
    expect(aurora?.def.zeroday).toBe(0);
    expect(aurora?.bel.ember.spray).toBe(0.6);
    expect(aurora?.bel.nyx.spray).toBe(0.6);
    expect(ember?.def.phish).toBe(0.05);
    expect(ember?.bel.aurora.spray).toBe(0.15);
  });

  it('a nation with no agent setup behaves exactly like before (same seed, same war)', () => {
    const plain = new Engine({ seed: 9 });
    const empty = new Engine({ seed: 9, agents: {} });
    plain.begin();
    empty.begin();
    plain.runMatch(2000);
    empty.runMatch(2000);
    expect(empty.serialize()).toBe(plain.serialize());
  });

  it('the same seed and agents always play the same war, and a save continues identically', () => {
    const agents = { aurora: veteranParams() };
    const a = new Engine({ seed: 11, agents });
    const b = new Engine({ seed: 11, agents });
    a.begin();
    b.begin();
    a.runUntil(() => a.state.match >= 2, 2000);
    b.runUntil(() => b.state.match >= 2, 2000);
    expect(b.serialize()).toBe(a.serialize());
    const resumed = Engine.fromJSON(a.serialize(), CONFIG, agents);
    a.runUntil(() => false, 40);
    resumed.runUntil(() => false, 40);
    expect(resumed.serialize()).toBe(a.serialize());
  });

  it('Veterans change the war compared with Rookies on the same seed', () => {
    const rookie = new Engine({ seed: 11 });
    const veteran = new Engine({ seed: 11, agents: allVeterans(veteranParams()) });
    rookie.begin();
    veteran.begin();
    rookie.runUntil(() => false, 30);
    veteran.runUntil(() => false, 30);
    expect(veteran.serialize()).not.toBe(rookie.serialize());
  });

  it('setAgents takes effect at the next reset', () => {
    const engine = new Engine({ seed: 5 });
    engine.setAgents({ ember: veteranParams() });
    expect(engine.state.nations[1]?.w.phish).toBe(1);
    engine.reset(5);
    expect(engine.state.nations[1]?.w.phish).toBe(2.5);
  });

  it("the planner and defender read the acting nation's own numbers", () => {
    const { ctx, aurora, ember } = makeCtx();
    ctx.agentCfg = {
      aurora: agentConfig(CONFIG, {
        ...veteranParams(),
        planner: { domainControllerBonus: 9 } as never,
      }),
    };
    expect(cfgFor(ctx, 'aurora').planner.domainControllerBonus).toBe(9);
    expect(cfgFor(ctx, 'ember')).toBe(ctx.cfg);
    expect(lateralValue(ctx, 'dc', 'aurora')).toBeGreaterThan(lateralValue(ctx, 'dc', 'ember') + 5);

    // Nobody is inside, so calm mode multiplies patching by each nation's own calmPatch.
    const patchAurora = defenseWeights(ctx, aurora).patch;
    const patchEmber = defenseWeights(ctx, ember).patch;
    expect(patchAurora / patchEmber).toBeCloseTo(3 / CONFIG.defender.calmPatch);
  });
});

describe('the Veteran model file', () => {
  const valid = {
    format: MODEL_FORMAT,
    version: MODEL_VERSION,
    training: { method: 'es', generations: 5, extra: { nested: true } },
    results: { rate: 55.5 },
    params: {
      planner: { temperature: 0.2 },
      defender: {},
      startW: { phish: 2 },
      startDw: {},
      startDocW: {},
    },
  };

  it('accepts a valid file and keeps only text and numbers in the notes', () => {
    const model = parseVeteranModel(valid);
    expect(model?.params.planner.temperature).toBe(0.2);
    expect(model?.params.startW.phish).toBe(2);
    expect(model?.training).toEqual({ method: 'es', generations: 5 });
  });

  it('rejects the wrong format, the wrong version and non-objects', () => {
    for (const bad of [
      null,
      42,
      'text',
      {},
      { ...valid, format: 'other' },
      { ...valid, version: 99 },
      { ...valid, params: null },
    ]) {
      expect(parseVeteranModel(bad)).toBeNull();
    }
  });

  it('clamps out-of-range numbers and ignores unknown keys and non-numbers', () => {
    const model = parseVeteranModel({
      ...valid,
      params: {
        planner: { temperature: 99, riskWeight: 'high', hack: 1 },
        defender: { emergencyThreat: -5 },
        startW: { phish: 1e9, nonsense: 3 },
        startDw: null,
        startDocW: { hunter: Number.NaN },
      },
    });
    expect(model?.params.planner.temperature).toBe(PLANNER_BOUNDS.temperature[1]);
    expect(model?.params.planner.riskWeight).toBeUndefined();
    expect(model?.params.planner).not.toHaveProperty('hack');
    expect(model?.params.defender.emergencyThreat).toBe(DEFENDER_BOUNDS.emergencyThreat[0]);
    expect(model?.params.startW.phish).toBe(3);
    expect(model?.params.startW).not.toHaveProperty('nonsense');
    expect(model?.params.startDocW.hunter).toBeUndefined();
  });
});
