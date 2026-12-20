// The attacker's brain (B6.7): choose a target nation, list possible moves, score them with the
// nation's beliefs, then pick one (usually the best, sometimes a random exploration move).
//
// Mentor note: the score is  pSuccess * value  -  riskWeight * pDetect  +  small bonus for
// techniques that have worked before. "Softmax" turns the scores into probabilities so that
// better moves are likelier but not certain. "Exploration" (12% random) keeps it learning.

import { cfgFor } from './agents';
import { DOCTRINES } from './data/doctrines';
import { ENTRY_NODES, ENTRY_TECHS_BY_NODE, NODES, neighbors } from './data/network';
import { FAVORITE_TECHS, TECHNIQUES } from './data/techniques';
import { anchorKey, getNation, leader, progress } from './nation';
import { chance, pick, softmaxIndex, weightedIndex } from './rng';
import type { AttackTechKey, Nation, NationId, NodeId, Packet, SimContext, TechKey } from './types';

/** One possible move with its estimated odds and score. */
export interface Move {
  tech: AttackTechKey;
  target: NodeId;
  /** Estimated chance of success, from the nation's beliefs. */
  pSuccess: number;
  /** Estimated chance of being detected. */
  pDetect: number;
  score: number;
}

/** Value of a lateral move to `node`: the machine's value, plus bonuses for key machines. */
export function lateralValue(ctx: SimContext, node: NodeId, owner?: NationId): number {
  const P = (owner ? cfgFor(ctx, owner) : ctx.cfg).planner;
  const linksToVault = (neighbors(node, false) as NodeId[]).includes('db');
  return (
    NODES[node].value +
    (linksToVault ? P.linkToVaultBonus : 0) +
    (node === 'dc' ? P.domainControllerBonus : 0)
  );
}

/** Pick which nation to attack. Never an ally. A betrayer keeps hitting its former ally. */
export function chooseTargetNation(
  ctx: SimContext,
  attacker: Nation,
): { enemy: Nation; betrayal: boolean } {
  const { state, rng } = ctx;
  const P = cfgFor(ctx, attacker.id).planner;
  const enemies = state.nations.filter((n) => n.id !== attacker.id && n.id !== attacker.ally);

  if (attacker.focusN > 0 && attacker.focus && enemies.some((n) => n.id === attacker.focus)) {
    attacker.focusN -= 1;
    return { enemy: getNation(state, attacker.focus), betrayal: true };
  }

  const top = leader(state);
  const weights = enemies.map((enemy) => {
    const belief = attacker.bel[enemy.id];
    // "Softness": how weak do we think this nation's defenses are, on average?
    const softness =
      FAVORITE_TECHS.reduce((sum, k) => sum + (1 - belief[k]), 0) / FAVORITE_TECHS.length;
    return (
      P.targetBase +
      P.targetPerHeldNode * attacker.held[enemy.id].length +
      (enemy === top ? P.targetLeaderBonus : 0) +
      (progress(enemy, attacker) > 0 ? P.targetRetaliationBonus : 0) +
      softness * P.targetSoftnessWeight
    );
  });
  return { enemy: enemies[weightedIndex(rng, weights)] as Nation, betrayal: false };
}

/** List every move the attacker could make against `enemy` right now, with scores. */
export function listMoves(ctx: SimContext, attacker: Nation, enemy: Nation): Move[] {
  const { rng } = ctx;
  const cfg = cfgFor(ctx, attacker.id);
  const P = cfg.planner;
  const held = attacker.held[enemy.id];
  const belief = attacker.bel[enemy.id];
  const stealth = DOCTRINES[attacker.doc].stealth;
  const moves: Move[] = [];

  const add = (tech: AttackTechKey, target: NodeId, value: number): void => {
    const estimate = belief[tech];
    const pSuccess = TECHNIQUES[tech].base * (1 - cfg.resolve.defenseEffect * estimate);
    const pDetect = (cfg.resolve.detectBase + cfg.resolve.detectPerDefense * estimate) * stealth;
    const score =
      pSuccess * value - pDetect * P.riskWeight + Math.log(attacker.w[tech] + 0.01) * P.weightBonus;
    moves.push({ tech, target, pSuccess, pDetect, score });
  };

  if (held.includes('db')) {
    // Inside the crown jewels: steal them or lock them.
    add('exfil', 'db', P.exfilValue);
    add('ransom', 'db', P.ransomValue * (1 - belief.ransom));
  } else {
    // Lateral moves: machines next to ones we already hold.
    const frontier: NodeId[] = [];
    for (const node of held) {
      for (const next of neighbors(node, enemy.seg > 0)) {
        if (!held.includes(next) && !frontier.includes(next)) frontier.push(next);
      }
    }
    for (const node of frontier) {
      for (const tech of ['creds', 'pth', 'privesc'] as const)
        add(tech, node, lateralValue(ctx, node, attacker.id));
    }

    // Entry moves: always while we hold little, otherwise only sometimes.
    if (held.length < P.entryAlwaysBelow || chance(rng, P.entryConsiderChance)) {
      for (const node of ENTRY_NODES) {
        if (held.includes(node)) continue;
        for (const tech of ENTRY_TECHS_BY_NODE[node] ?? []) add(tech, node, P.entryValue);
      }
    }

    // Utility moves: hide inside, and plant persistence.
    if (held.length > 0) {
      const average = FAVORITE_TECHS.reduce((sum, k) => sum + belief[k], 0) / FAVORITE_TECHS.length;
      add('evade', pick(rng, held), P.evadeBase + average * P.evadePerBelief);
      for (const node of held) {
        if (!attacker.anch.includes(anchorKey(enemy, node))) {
          add('persist', node, P.persistBase + NODES[node].value * P.persistPerValue);
        }
      }
    }
  }
  return moves;
}

/** Choose one move: explore at random now and then, otherwise softmax over the scores. */
export function chooseMove(ctx: SimContext, moves: Move[], owner?: NationId): Move {
  const { rng } = ctx;
  const cfg = owner ? cfgFor(ctx, owner) : ctx.cfg;
  if (chance(rng, cfg.planner.explorationRate)) return pick(rng, moves);
  const index = softmaxIndex(
    rng,
    moves.map((m) => m.score),
    cfg.planner.temperature,
  );
  return moves[index] as Move;
}

/** The attacker acts: plan, then launch an attack packet toward the chosen machine. */
export function launchAttack(ctx: SimContext, attacker: Nation): void {
  const { state, rng, bus } = ctx;
  const cfg = cfgFor(ctx, attacker.id);
  const P = cfg.planner;
  const { enemy, betrayal } = chooseTargetNation(ctx, attacker);
  const moves = listMoves(ctx, attacker, enemy);

  if (moves.length === 0) {
    attacker.cd = P.idleCooldown;
    return;
  }

  const move = chooseMove(ctx, moves, attacker.id);
  let tech: TechKey = move.tech;
  const target = move.target;

  // The zero-day rule: when a key machine looks too well defended, spend the one zero-day.
  if (
    !attacker.zero &&
    TECHNIQUES[tech].stage === 'lateral' &&
    (target === 'dc' || target === 'db') &&
    move.pSuccess < P.zeroDayOddsBelow &&
    chance(rng, P.zeroDayChance)
  ) {
    tech = 'zeroday';
    bus.emit('thought', {
      nation: attacker.id,
      thought: { kind: 'zeroDayDecision', enemy: enemy.id, node: target, odds: move.pSuccess },
    });
  } else if (chance(rng, P.planThoughtChance)) {
    bus.emit('thought', {
      nation: attacker.id,
      thought: {
        kind: 'plan',
        tech,
        enemy: enemy.id,
        node: target,
        odds: move.pSuccess,
        risk: move.pDetect,
      },
    });
  }

  // While a honeypot is up, an entry attack may land on the decoy instead.
  const honeypot =
    enemy.honey > 0 &&
    TECHNIQUES[tech].stage === 'entry' &&
    chance(rng, cfg.resolve.honeypotHitChance);

  // Lateral moves and zero-days start from a held neighbor; everything else from the internet.
  let from: NodeId | null = null;
  const held = attacker.held[enemy.id];
  const source = held.find((node) => (neighbors(node, false) as NodeId[]).includes(target));
  if (source && (TECHNIQUES[tech].stage === 'lateral' || tech === 'zeroday')) from = source;

  const isSlowEntry = TECHNIQUES[tech].stage === 'entry' || tech === 'zeroday';
  const packet: Packet = {
    id: state.nextPacketId++,
    attacker: attacker.id,
    defender: enemy.id,
    tech,
    target,
    honeypot,
    from,
    t: 0,
    duration: isSlowEntry ? cfg.resolve.travelEntry : cfg.resolve.travelOther,
    betrayal,
  };
  attacker.busy = true;
  state.packets.push(packet);
  bus.emit('attackLaunched', {
    attacker: attacker.id,
    defender: enemy.id,
    tech,
    target,
    from,
    honeypot,
    duration: packet.duration,
    version: attacker.ver[tech],
    betrayal,
  });
}
