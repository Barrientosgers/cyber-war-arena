// Creating nations and small helpers for reading and changing their state.

import type { AgentParams } from './agents';
import type { Config, NationDef } from './config';
import { NATION_IDS } from './config';
import { ATTACK_TECHS, FAVORITE_TECHS, TECH_KEYS } from './data/techniques';
import { DEFENSE_KEYS } from './data/defenses';
import { DOCTRINE_KEYS } from './data/doctrines';
import { NODES } from './data/network';
import type { Random } from './rng';
import type { GameState, Nation, NationId, NodeId, AttackTechKey, TechKey } from './types';

/** Build an object with one entry per key. */
function fromKeys<K extends string, V>(keys: readonly K[], make: (key: K) => V): Record<K, V> {
  const result = {} as Record<K, V>;
  for (const key of keys) result[key] = make(key);
  return result;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createNation(
  def: NationDef,
  cfg: Config,
  rng: Random,
  agent?: AgentParams,
): Nation {
  const n = cfg.nation;
  return {
    id: def.id,
    w: fromKeys(
      ATTACK_TECHS,
      (k) => agent?.startW[k] ?? n.startWeightOverrides[k] ?? n.startWeight,
    ),
    // Zero-day defense is always 0: nobody can prepare for the unknown.
    def: fromKeys(TECH_KEYS, (k) => (k === 'zeroday' ? 0 : (agent?.startDef[k] ?? n.startDefense))),
    ver: fromKeys(TECH_KEYS, () => 1),
    dw: fromKeys(DEFENSE_KEYS, (k) => agent?.startDw[k] ?? n.startDefenseWeight),
    docW: fromKeys(DOCTRINE_KEYS, (k) => agent?.startDocW[k] ?? n.startDoctrineWeight),
    doc: 'blitz',
    wins: 0,
    held: fromKeys(NATION_IDS, () => []),
    path: fromKeys(NATION_IDS, () => []),
    anch: [],
    bel: fromKeys(NATION_IDS, () =>
      fromKeys(ATTACK_TECHS, (k) => agent?.startBel[k] ?? n.startBelief),
    ),
    obs: fromKeys(ATTACK_TECHS, () => 0),
    busy: false,
    cd: rng.next() * n.firstAttackDelayMax,
    dcd: n.firstDefenseDelayBase + rng.next(),
    honey: 0,
    seg: 0,
    backup: false,
    zero: false,
    ally: null,
    focus: null,
    focusN: 0,
    fav: null,
  };
}

export function getNation(state: GameState, id: NationId): Nation {
  return state.nations.find((n) => n.id === id) as Nation;
}

export function rivalsOf(state: GameState, nation: Nation): Nation[] {
  return state.nations.filter((n) => n.id !== nation.id);
}

/** Does `attacker` hold `node` inside `defender`'s network? */
export function holds(attacker: Nation, defender: Nation, node: NodeId): boolean {
  return attacker.held[defender.id].includes(node);
}

/** An attacker's progress inside a network: the sum of the values of the machines it holds. */
export function progress(attacker: Nation, defender: Nation): number {
  return attacker.held[defender.id].reduce((sum, node) => sum + NODES[node].value, 0);
}

/** The nation with strictly the most wins, or null when there is a tie at the top. */
export function leader(state: GameState): Nation | null {
  const sorted = [...state.nations].sort((a, b) => b.wins - a.wins);
  const [first, second] = sorted;
  return first && second && first.wins > second.wins ? first : null;
}

/** The non-utility technique the nation currently prefers most. */
export function favoriteTech(nation: Nation): AttackTechKey {
  return FAVORITE_TECHS.reduce((a, b) => (nation.w[a] >= nation.w[b] ? a : b));
}

/** The technique the nation defends against best. */
export function strongestDefense(nation: Nation): AttackTechKey {
  return ATTACK_TECHS.reduce((a, b) => (nation.def[a] >= nation.def[b] ? a : b));
}

export function anchorKey(defender: Nation, node: NodeId): string {
  return `${defender.id}:${node}`;
}

/**
 * Throw `attacker` out of `node` inside `defender`'s network.
 * If the attacker planted persistence there, the anchor is used up instead ("persistence saves
 * them once") and the attacker keeps the machine.
 */
export function evictFoothold(
  attacker: Nation,
  defender: Nation,
  node: NodeId,
): 'anchor' | 'evicted' {
  const key = anchorKey(defender, node);
  if (attacker.anch.includes(key)) {
    attacker.anch = attacker.anch.filter((a) => a !== key);
    return 'anchor';
  }
  attacker.held[defender.id] = attacker.held[defender.id].filter((n) => n !== node);
  attacker.path[defender.id] = attacker.path[defender.id].filter((s) => s.node !== node);
  return 'evicted';
}

/** Which technique does a path step show, ignoring zero-day (which has no defense level)? */
export function isAttackTech(tech: TechKey): tech is AttackTechKey {
  return tech !== 'zeroday';
}
