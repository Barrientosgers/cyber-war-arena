// Shared types for the simulation. Everything in the game state is plain data
// (numbers, strings, arrays, objects) so the whole state can be saved as JSON.

import type { Config } from './config';
import type { EventBus } from './events';
import type { Random } from './rng';

export type NationId = 'aurora' | 'ember' | 'nyx';

export type TechKey =
  | 'phish'
  | 'exploit'
  | 'spray'
  | 'supply'
  | 'creds'
  | 'pth'
  | 'privesc'
  | 'evade'
  | 'persist'
  | 'zeroday'
  | 'exfil'
  | 'ransom';

/** Every technique except the zero-day, which is not in the normal attack pool. */
export type AttackTechKey = Exclude<TechKey, 'zeroday'>;

export type TechStage = 'entry' | 'lateral' | 'utility' | 'special' | 'exfil';

export type DefenseKey = 'patch' | 'hunt' | 'honeypot' | 'segment' | 'rotate' | 'backup';

export type DoctrineKey = 'blitz' | 'stealth' | 'fortress' | 'hunter';

export type NodeId = 'mail' | 'web' | 'lap1' | 'lap2' | 'file' | 'dc' | 'db';

/** One step of an attacker's path through a rival network (used by the kill chain replay). */
export interface KillStep {
  node: NodeId;
  tech: TechKey;
}

export interface Nation {
  id: NationId;
  /** Attack preference weights. */
  w: Record<AttackTechKey, number>;
  /** Defense level against each technique, 0 to 1. Zero-day is always 0. */
  def: Record<TechKey, number>;
  /** Technique versions (attackers invent v2, v3...). */
  ver: Record<TechKey, number>;
  /** Defense action weights. */
  dw: Record<DefenseKey, number>;
  /** Doctrine weights. */
  docW: Record<DoctrineKey, number>;
  doc: DoctrineKey;
  /** Wins this season. */
  wins: number;
  /** held[enemy]: this nation's footholds inside the enemy's network. */
  held: Record<NationId, NodeId[]>;
  /** path[enemy]: ordered steps taken inside the enemy's network. */
  path: Record<NationId, KillStep[]>;
  /** Persistence anchors, written "enemyId:nodeId". */
  anch: string[];
  /** Beliefs: bel[enemy][tech] = my estimate of the enemy's defense (opponent modeling). */
  bel: Record<NationId, Record<AttackTechKey, number>>;
  /** How many times each technique was observed (and stopped or seen) against me. */
  obs: Record<AttackTechKey, number>;
  /** True while one of my attacks is in flight. */
  busy: boolean;
  /** Seconds until my next attack. */
  cd: number;
  /** Seconds until my next defensive action. */
  dcd: number;
  /** Seconds of honeypot left. */
  honey: number;
  /** Seconds of segmentation left. */
  seg: number;
  backup: boolean;
  /** Zero-day already used this match. */
  zero: boolean;
  ally: NationId | null;
  /** Betrayal target, and how many focused attacks remain. */
  focus: NationId | null;
  focusN: number;
  /** Current favorite technique (for "switching tactics" thoughts). */
  fav: AttackTechKey | null;
}

/** An attack in flight. `t` goes from 0 to 1; at 1 it is resolved. */
export interface Packet {
  id: number;
  attacker: NationId;
  defender: NationId;
  tech: TechKey;
  target: NodeId;
  /** Aimed at the decoy server instead of the real target. */
  honeypot: boolean;
  /** Starting node (a held neighbor), or null when it comes from the internet. */
  from: NodeId | null;
  t: number;
  duration: number;
  /** Part of a betrayal focus (gets a success bonus). */
  betrayal: boolean;
}

export type Phase = 'playing' | 'intermission' | 'champion';

export interface Champion {
  season: number;
  nation: NationId;
  wins: number;
  doctrine: DoctrineKey;
}

export interface MatchResult {
  winner: NationId;
  loser: NationId;
  how: 'exfil' | 'ransom';
  steps: KillStep[];
}

export interface Prediction {
  pick: NationId | null;
  correct: number;
  total: number;
  streak: number;
}

export interface GameState {
  seed: number;
  /** Current state of the random generator. */
  rngState: number;
  nations: Nation[];
  season: number;
  match: number;
  /** Seconds since this match started. */
  clock: number;
  phase: Phase;
  /** Seconds left in the intermission or champion screen. */
  phaseTimer: number;
  /** Accumulates to 1 second, then the alliance check runs. */
  allianceTimer: number;
  packets: Packet[];
  nextPacketId: number;
  champions: Champion[];
  lastResult: MatchResult | null;
  prediction: Prediction;
}

/** Everything a rule function needs. The state is mutated in place. */
export interface SimContext {
  state: GameState;
  rng: Random;
  cfg: Config;
  /** Veteran nations' own planner/defender numbers (see agents.ts). Rookies use `cfg`. */
  agentCfg?: Partial<Record<NationId, Config>>;
  bus: EventBus;
}
