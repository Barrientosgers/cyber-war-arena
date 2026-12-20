// Self-play training for the Veteran agents, using an evolution strategy (ES).
//
// The idea in plain words:
//   1. Keep an "average agent": a list of ~40 numbers (how greedy it is, how much it fears being
//      noticed, which attacks it likes at the start...). It starts as the Rookie.
//   2. Each generation, make 20 slightly mutated copies of it.
//   3. Every copy plays full seasons against Rookies and against the best agent found so far.
//      All copies play the SAME seeds, so luck cannot favor one of them.
//   4. Keep the best 5 copies, blend them into the new average, shrink the mutations a little.
//   5. Repeat. Every few generations, test the average agent on fresh seeds to draw the learning
//      curve and remember the best one.
//
// No neural network and no libraries: it only changes the numbers listed in src/sim/agents.ts,
// never the rules of the game. Run:  npm run train  (about 10 minutes)
//
// Options (all optional):  --minutes 20   --generations 60   --population 20   --seed 20260101

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  GENES,
  MODEL_FORMAT,
  MODEL_VERSION,
  paramsFromGenome,
  rookieGenome,
  type AgentParams,
  type VeteranModel,
} from '../src/sim/agents';
import { Rng } from '../src/sim/rng';
import { playSeries } from './arena';
import { curveToSvg } from './chart';

function option(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  const value = index >= 0 ? Number(process.argv[index + 1]) : NaN;
  return Number.isFinite(value) ? value : fallback;
}

export interface TrainSettings {
  minutes: number;
  generations: number;
  population: number;
  elites: number;
  seed: number;
  /** Seasons each candidate plays per generation, against each of the two opponent setups. */
  seasonsPerEval: number;
  initialSigma: number;
  sigmaDecay: number;
  sigmaFloor: number;
  /** The learning curve is measured every N generations on fixed validation seeds. */
  validateEvery: number;
  validationMatches: number;
}

export interface CurvePoint {
  generation: number;
  /** Win rate of the average agent against two Rookies, on the fixed validation seeds. */
  validation: number;
  /** Mean fitness of the candidates this generation (their own training seeds). */
  meanFitness: number;
  bestFitness: number;
  sigma: number;
  seconds: number;
}

export interface TrainResult {
  params: AgentParams;
  curve: CurvePoint[];
  generations: number;
  seconds: number;
  bestValidation: number;
}

const toUnit = (genome: number[]): number[] =>
  genome.map((v, i) => {
    const gene = GENES[i] as (typeof GENES)[number];
    return (v - gene.min) / (gene.max - gene.min);
  });
const fromUnit = (unit: number[]): number[] =>
  unit.map((u, i) => {
    const gene = GENES[i] as (typeof GENES)[number];
    return gene.min + Math.min(1, Math.max(0, u)) * (gene.max - gene.min);
  });

/** A normally distributed random number (Box-Muller), from the seeded generator. */
function gaussian(rng: Rng): number {
  const u = Math.max(1e-12, rng.next());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next());
}

export function train(
  settings: TrainSettings,
  log: (line: string) => void = console.log,
): TrainResult {
  const rng = new Rng(settings.seed);
  const started = Date.now();
  const dim = GENES.length;
  let mean = toUnit(rookieGenome());
  let sigma = settings.initialSigma;
  let best: AgentParams = paramsFromGenome(rookieGenome());
  let bestValidation = -1;
  const curve: CurvePoint[] = [];
  // Validation seeds never change and are never used for selection of candidates.
  const validationSeed = settings.seed + 900_000_000;
  const matchesPerEval = settings.seasonsPerEval * 7;

  const weights = Array.from(
    { length: settings.elites },
    (_, i) => Math.log(settings.elites + 0.5) - Math.log(i + 1),
  );
  const weightSum = weights.reduce((a, b) => a + b, 0);

  let generation = 0;
  for (; generation < settings.generations; generation++) {
    if ((Date.now() - started) / 60_000 >= settings.minutes) break;
    const trainSeed = settings.seed + generation * 100_003;

    const candidates = Array.from({ length: settings.population }, () => {
      const noise = Array.from({ length: dim }, () => gaussian(rng));
      const unit = mean.map((m, i) => Math.min(1, Math.max(0, m + sigma * (noise[i] as number))));
      return unit;
    });

    const scored = candidates.map((unit) => {
      const params = paramsFromGenome(fromUnit(unit));
      // Half the games are against two Rookies, half against the best agent so far (plus a Rookie).
      const vsRookies = playSeries({
        challenger: params,
        field: [null, null],
        baseSeed: trainSeed,
        matches: matchesPerEval,
      });
      const vsBest = playSeries({
        challenger: params,
        field: [best, null],
        baseSeed: trainSeed + 50_000,
        matches: matchesPerEval,
      });
      return { unit, fitness: (vsRookies.rate + vsBest.rate) / 2 };
    });
    scored.sort((a, b) => b.fitness - a.fitness);
    const elites = scored.slice(0, settings.elites);

    // New average = weighted blend of the elites (better ones count more).
    mean = mean.map(
      (_, i) =>
        elites.reduce((sum, e, k) => sum + (weights[k] as number) * (e.unit[i] as number), 0) /
        weightSum,
    );
    sigma = Math.max(settings.sigmaFloor, sigma * settings.sigmaDecay);

    const meanFitness = scored.reduce((s, c) => s + c.fitness, 0) / scored.length;
    const bestFitness = (scored[0] as { fitness: number }).fitness;
    let validation = NaN;
    if ((generation + 1) % settings.validateEvery === 0 || generation === 0) {
      const params = paramsFromGenome(fromUnit(mean));
      validation = playSeries({
        challenger: params,
        field: [null, null],
        baseSeed: validationSeed,
        matches: settings.validationMatches,
      }).rate;
      // "Keep the best": the average agent that did best on the validation seeds becomes the
      // sparring partner for the next generations.
      if (validation > bestValidation) {
        bestValidation = validation;
        best = params;
      }
    }
    const seconds = (Date.now() - started) / 1000;
    curve.push({
      generation: generation + 1,
      validation,
      meanFitness,
      bestFitness,
      sigma,
      seconds,
    });
    log(
      `gen ${String(generation + 1).padStart(3)}  fitness mean ${(meanFitness * 100).toFixed(1)}% best ${(bestFitness * 100).toFixed(1)}%  sigma ${sigma.toFixed(3)}` +
        (Number.isNaN(validation)
          ? ''
          : `  | validation vs Rookies ${(validation * 100).toFixed(1)}%`) +
        `  [${seconds.toFixed(0)}s]`,
    );
  }

  return {
    params: best,
    curve,
    generations: generation,
    seconds: (Date.now() - started) / 1000,
    bestValidation,
  };
}

export function defaultSettings(): TrainSettings {
  return {
    minutes: option('minutes', 20),
    generations: option('generations', 60),
    population: option('population', 20),
    elites: Math.max(2, Math.round(option('population', 20) / 4)),
    seed: option('seed', 20260101),
    seasonsPerEval: option('seasons', 12),
    initialSigma: option('sigma', 0.12),
    sigmaDecay: option('decay', 0.97),
    sigmaFloor: option('floor', 0.03),
    validateEvery: 5,
    validationMatches: 300,
  };
}

// ---- Run from the command line ----------------------------------------------------------------

const isMain = process.argv[1]?.endsWith('train.ts');
if (isMain) {
  const settings = defaultSettings();
  console.log(
    `Training Veteran agents: ${GENES.length} numbers, population ${settings.population}, up to ${settings.generations} generations or ${settings.minutes} minutes.\n`,
  );
  const result = train(settings);
  const model: VeteranModel = {
    format: MODEL_FORMAT,
    version: MODEL_VERSION,
    training: {
      method: 'evolution strategy (self-play)',
      population: settings.population,
      elites: settings.elites,
      generations: result.generations,
      seasonsPerEvaluation: settings.seasonsPerEval,
      initialSigma: settings.initialSigma,
      seed: settings.seed,
      seconds: Math.round(result.seconds),
    },
    results: {
      validationWinRateVsRookies: Math.round(result.bestValidation * 1000) / 10,
      note: 'win rate in percent, one Veteran against two Rookies, fixed validation seeds (random play is about 33)',
    },
    params: result.params,
  };
  const out = new URL('../public/models/veteran-agents.json', import.meta.url).pathname;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(model, null, 2)}\n`);
  const curveOut = new URL('../docs/training-curve.json', import.meta.url).pathname;
  writeFileSync(curveOut, `${JSON.stringify(result.curve, null, 2)}\n`);
  writeFileSync(
    new URL('../docs/media/training-curve.svg', import.meta.url).pathname,
    curveToSvg(result.curve),
  );
  console.log(
    `\nSaved ${out}\nBest validation win rate vs Rookies: ${(result.bestValidation * 100).toFixed(1)}%  (${result.generations} generations, ${result.seconds.toFixed(0)} s)`,
  );
}
