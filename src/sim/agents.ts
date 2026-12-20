// Agent parameters: what makes a "Veteran" different from a "Rookie".
//
// A Rookie is the original behavior: every nation starts from the default numbers in config.ts and
// learns live. A Veteran is the same nation with a different set of numbers: where it STARTS (its
// first attack preferences, defense habits and doctrine preferences) and how it THINKS (planner and
// defender settings such as how greedy or how risk-averse it is). Self-play training
// (training/train.ts) searches for good numbers and saves them as a VeteranModel JSON file.
//
// Only "skill" numbers are tunable. The rules of the game (success chances, costs, timings) are
// not, so a Veteran cannot cheat: it plays the same game, with better habits.
//
// This file is pure (no DOM), like the rest of src/sim.

import type { Config } from './config';
import { CONFIG } from './config';
import type { AttackTechKey, DefenseKey, DoctrineKey, NationId, TechKey } from './types';

/** The numbers that make up one agent's personality and starting knowledge. */
export interface AgentParams {
  planner: Partial<Record<PlannerKey, number>>;
  defender: Partial<Record<DefenderKey, number>>;
  /** Starting attack preference per technique. */
  startW: Partial<Record<AttackTechKey, number>>;
  /** Starting weight of each defensive action. */
  startDw: Partial<Record<DefenseKey, number>>;
  /** Starting preference for each doctrine. */
  startDocW: Partial<Record<DoctrineKey, number>>;
  /** Starting defense level against each technique: lessons a seasoned nation already learned. */
  startDef: Partial<Record<Exclude<TechKey, 'zeroday'>, number>>;
  /** Starting belief about how well rivals defend each technique (the same for every rival). */
  startBel: Partial<Record<AttackTechKey, number>>;
}

export type AgentMode = 'rookie' | 'veteran';

/** Allowed range of each tunable number: [min, max]. */
export const PLANNER_BOUNDS = {
  temperature: [0.05, 1.2],
  explorationRate: [0, 0.4],
  riskWeight: [0.2, 3],
  weightBonus: [0, 0.5],
  exfilValue: [3, 10],
  ransomValue: [3, 10],
  entryValue: [0.5, 3],
  evadeBase: [0, 2],
  evadePerBelief: [0, 4],
  persistBase: [0, 1.5],
  zeroDayOddsBelow: [0.05, 0.6],
  zeroDayChance: [0.05, 0.9],
  targetLeaderBonus: [0, 4],
  targetSoftnessWeight: [0, 5],
} as const satisfies Record<string, readonly [number, number]>;

export const DEFENDER_BOUNDS = {
  emergencyThreat: [2, 10],
  emergencyRotate: [0.5, 5],
  emergencySegment: [0.5, 5],
  emergencyBackup: [0.5, 5],
  emergencyHunt: [0.5, 5],
  calmPatch: [0.5, 4],
  calmHoneypot: [0.5, 4],
} as const satisfies Record<string, readonly [number, number]>;

export type PlannerKey = keyof typeof PLANNER_BOUNDS;
export type DefenderKey = keyof typeof DEFENDER_BOUNDS;

export const START_W_BOUNDS = [0.2, 3] as const;
export const START_DW_BOUNDS = [0.5, 3] as const;
export const START_DOCW_BOUNDS = [0.3, 3] as const;
export const START_DEF_BOUNDS = [0, 0.5] as const;
export const START_BEL_BOUNDS = [0.05, 0.9] as const;

const ATTACK_KEYS: AttackTechKey[] = [
  'phish',
  'exploit',
  'spray',
  'supply',
  'creds',
  'pth',
  'privesc',
  'evade',
  'persist',
  'exfil',
  'ransom',
];
const DEFENSE_KEYS: DefenseKey[] = ['patch', 'hunt', 'honeypot', 'segment', 'rotate', 'backup'];
const DOCTRINE_KEYS: DoctrineKey[] = ['blitz', 'stealth', 'fortress', 'hunter'];

const clamp = (value: number, [min, max]: readonly [number, number]): number =>
  Math.min(max, Math.max(min, value));

/** One tunable number, described so training can treat all of them uniformly. */
export interface Gene {
  group: 'planner' | 'defender' | 'startW' | 'startDw' | 'startDocW' | 'startDef' | 'startBel';
  key: string;
  min: number;
  max: number;
  /** The Rookie value (what the default config uses). */
  rookie: number;
}

/** Every tunable number, in a fixed order. The training "genome" is one value per gene. */
export const GENES: readonly Gene[] = [
  ...(Object.keys(PLANNER_BOUNDS) as PlannerKey[]).map((key) => ({
    group: 'planner' as const,
    key,
    min: PLANNER_BOUNDS[key][0],
    max: PLANNER_BOUNDS[key][1],
    rookie: CONFIG.planner[key],
  })),
  ...(Object.keys(DEFENDER_BOUNDS) as DefenderKey[]).map((key) => ({
    group: 'defender' as const,
    key,
    min: DEFENDER_BOUNDS[key][0],
    max: DEFENDER_BOUNDS[key][1],
    rookie: CONFIG.defender[key],
  })),
  ...ATTACK_KEYS.map((key) => ({
    group: 'startW' as const,
    key,
    min: START_W_BOUNDS[0],
    max: START_W_BOUNDS[1],
    rookie: CONFIG.nation.startWeightOverrides[key] ?? CONFIG.nation.startWeight,
  })),
  ...DEFENSE_KEYS.map((key) => ({
    group: 'startDw' as const,
    key,
    min: START_DW_BOUNDS[0],
    max: START_DW_BOUNDS[1],
    rookie: CONFIG.nation.startDefenseWeight,
  })),
  ...DOCTRINE_KEYS.map((key) => ({
    group: 'startDocW' as const,
    key,
    min: START_DOCW_BOUNDS[0],
    max: START_DOCW_BOUNDS[1],
    rookie: CONFIG.nation.startDoctrineWeight,
  })),
  ...ATTACK_KEYS.map((key) => ({
    group: 'startDef' as const,
    key,
    min: START_DEF_BOUNDS[0],
    max: START_DEF_BOUNDS[1],
    rookie: CONFIG.nation.startDefense,
  })),
  ...ATTACK_KEYS.map((key) => ({
    group: 'startBel' as const,
    key,
    min: START_BEL_BOUNDS[0],
    max: START_BEL_BOUNDS[1],
    rookie: CONFIG.nation.startBelief,
  })),
];

/** A genome: one number per gene, each between the gene's min and max. */
export type Genome = number[];

/** The genome that reproduces Rookie behavior exactly. */
export function rookieGenome(): Genome {
  return GENES.map((g) => g.rookie);
}

/** Parameters with nothing set (every nation value falls back to the Rookie default). */
export function emptyParams(): AgentParams {
  return {
    planner: {},
    defender: {},
    startW: {},
    startDw: {},
    startDocW: {},
    startDef: {},
    startBel: {},
  };
}

/** Turn a genome into agent parameters (values outside the allowed range are clamped). */
export function paramsFromGenome(genome: Genome): AgentParams {
  const params = emptyParams();
  GENES.forEach((gene, i) => {
    const value = clamp(genome[i] ?? gene.rookie, [gene.min, gene.max]);
    (params[gene.group] as Record<string, number>)[gene.key] = value;
  });
  return params;
}

/** The reverse of paramsFromGenome (missing values fall back to the Rookie value). */
export function genomeFromParams(params: AgentParams): Genome {
  return GENES.map((gene) => {
    const value = (params[gene.group] as Record<string, number | undefined>)[gene.key];
    return typeof value === 'number' ? clamp(value, [gene.min, gene.max]) : gene.rookie;
  });
}

/** The full config for one nation: the shared config with this agent's planner/defender numbers. */
export function agentConfig(base: Config, params: AgentParams): Config {
  return {
    ...base,
    planner: { ...base.planner, ...params.planner },
    defender: { ...base.defender, ...params.defender },
  };
}

/** Which agents are Veterans in a game (nation -> parameters). Missing nations are Rookies. */
export type AgentSetup = Partial<Record<NationId, AgentParams>>;

/** The config a nation should use for its own decisions. */
export function cfgFor(
  ctx: { cfg: Config; agentCfg?: Partial<Record<NationId, Config>> },
  id: NationId,
): Config {
  return ctx.agentCfg?.[id] ?? ctx.cfg;
}

/** Everyone is a Veteran with the same parameters (the "Veteran mode" setting). */
export function allVeterans(params: AgentParams): AgentSetup {
  return { aurora: params, ember: params, nyx: params };
}

// ---- The saved model file ----------------------------------------------------------------------

export const MODEL_FORMAT = 'cyber-war-arena-veteran';
export const MODEL_VERSION = 1;

/** The contents of public/models/veteran-agents.json. */
export interface VeteranModel {
  format: typeof MODEL_FORMAT;
  version: number;
  /** How it was made (method, population, generations, seeds...). For humans. */
  training: Record<string, string | number>;
  /** Measured results at the end of training. For humans. */
  results: Record<string, string | number>;
  params: AgentParams;
}

/** Read a model file. Returns null unless it has the right format and version; numbers are clamped. */
export function parseVeteranModel(data: unknown): VeteranModel | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  if (m.format !== MODEL_FORMAT || m.version !== MODEL_VERSION) return null;
  if (typeof m.params !== 'object' || m.params === null) return null;
  const raw = m.params as Record<string, unknown>;
  const params = emptyParams();
  for (const gene of GENES) {
    const group = raw[gene.group];
    if (typeof group !== 'object' || group === null) continue;
    const value = (group as Record<string, unknown>)[gene.key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      (params[gene.group] as Record<string, number>)[gene.key] = clamp(value, [gene.min, gene.max]);
    }
  }
  const record = (value: unknown): Record<string, string | number> => {
    const out: Record<string, string | number> = {};
    if (typeof value === 'object' && value !== null) {
      for (const [k, v] of Object.entries(value)) {
        if (typeof v === 'string' || typeof v === 'number') out[k] = v;
      }
    }
    return out;
  };
  return {
    format: MODEL_FORMAT,
    version: MODEL_VERSION,
    training: record(m.training),
    results: record(m.results),
    params,
  };
}
