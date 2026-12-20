// What happens when an attack packet arrives (B6.6).
//
// Two dice are rolled: did the attack SUCCEED, and was it CAUGHT (noticed)? They are independent,
// so an attack can succeed and still be noticed (then the defender evicts the attacker).
// Mentor note: "beliefs" are the attacker's running guess of the defender's strength. Every result
// nudges that guess, which is how the AI learns its opponent (opponent modeling).

import { DOCTRINES } from './data/doctrines';
import { ATTACK_TECHS, TECHNIQUES } from './data/techniques';
import {
  anchorKey,
  clamp,
  evictFoothold,
  favoriteTech,
  getNation,
  holds,
  isAttackTech,
  strongestDefense,
} from './nation';
import { winMatch } from './match';
import { chance } from './rng';
import type { Packet, SimContext } from './types';

export function resolveAttack(ctx: SimContext, packet: Packet): void {
  const { state, rng, cfg, bus } = ctx;
  const R = cfg.resolve;
  const X = getNation(state, packet.attacker);
  const Y = getNation(state, packet.defender);
  const tech = packet.tech;
  const info = TECHNIQUES[tech];
  const attackerDoctrine = DOCTRINES[X.doc];
  const defenderDoctrine = DOCTRINES[Y.doc];
  const target = packet.target;
  // Zero-day is the one technique with no weight, belief or defense level.
  const attackTech = isAttackTech(tech) ? tech : null;
  const belief = X.bel[Y.id];
  const version = X.ver[tech];

  X.busy = false;
  X.cd = (R.cooldownMin + rng.next() * R.cooldownSpan) / attackerDoctrine.attackSpeed;

  // ---- Honeypot: the attack hit the decoy server -----------------------------------------
  if (packet.honeypot && attackTech) {
    belief[attackTech] += (1 - belief[attackTech]) * R.honeypotBeliefGain;
    Y.obs[attackTech] += 1;
    Y.def[attackTech] = Math.min(R.honeypotDefenseMax, Y.def[attackTech] + R.honeypotDefenseGain);
    X.w[attackTech] *= R.honeypotAttackerWeight;
    X.cd += R.honeypotAttackerDelay;
    Y.dw.honeypot = Math.min(R.defenseWeightMax, Y.dw.honeypot * R.honeypotDefenseWeightGain);
    bus.emit('honeypotTrap', { attacker: X.id, defender: Y.id, tech });
    return;
  }

  // ---- Roll the dice ---------------------------------------------------------------------
  const defense = attackTech ? Y.def[attackTech] : 0;
  const bonus = packet.betrayal ? R.betrayalBonus : 0;
  const successChance = Math.min(R.successCap, info.base * (1 - R.defenseEffect * defense) + bonus);
  const caughtChance = attackTech
    ? (R.detectBase + R.detectPerDefense * defense) * attackerDoctrine.stealth +
      defenderDoctrine.hunt * R.detectHuntFactor
    : R.zeroDayDetect;
  const success = chance(rng, successChance);
  const caught = chance(rng, caughtChance);

  bus.emit('attackResolved', {
    attacker: X.id,
    defender: Y.id,
    tech,
    target,
    success,
    caught,
    honeypot: false,
    defense,
  });

  if (!attackTech) X.zero = true;

  // ---- The attacker updates its beliefs about the defender -------------------------------
  if (attackTech) {
    if (success) belief[attackTech] *= R.beliefOnSuccess;
    else belief[attackTech] += (1 - belief[attackTech]) * R.beliefOnFailure;
    if (caught) belief[attackTech] = Math.min(R.beliefMax, belief[attackTech] + R.beliefOnCaught);
    if (!success || caught) Y.obs[attackTech] += 1;
  }

  if (success) {
    if (attackTech) {
      X.w[attackTech] *= R.weightOnSuccess;
      // "Learning by doing": using a technique also teaches the attacker to defend against it.
      X.def[attackTech] = Math.min(R.learnByDoingMax, X.def[attackTech] + R.learnByDoing);
    }

    if (tech === 'exfil') {
      winMatch(ctx, X, Y, 'exfil');
      return;
    }

    if (tech === 'ransom') {
      if (Y.backup) {
        // Backups make ransomware useless: the defender just restores.
        X.w.ransom *= R.ransomRestoredWeight;
        belief.ransom = R.ransomRestoredBelief;
        Y.dw.backup = Math.min(R.defenseWeightMax, Y.dw.backup * R.backupWeightGain);
        bus.emit('ransomRestored', { attacker: X.id, defender: Y.id });
      } else {
        winMatch(ctx, X, Y, 'ransom');
        return;
      }
    } else if (tech === 'evade') {
      const blinded = strongestDefense(Y);
      Y.def[blinded] *= R.evasionFactor;
      bus.emit('evasion', {
        attacker: X.id,
        defender: Y.id,
        target,
        blinded,
        level: Y.def[blinded],
      });
    } else if (tech === 'persist') {
      const key = anchorKey(Y, target);
      if (!X.anch.includes(key)) X.anch.push(key);
      bus.emit('persistence', { attacker: X.id, defender: Y.id, node: target });
    } else {
      // A normal breach: the attacker now holds the machine.
      if (!holds(X, Y, target)) X.held[Y.id].push(target);
      X.path[Y.id].push({ node: target, tech });
      bus.emit('breach', { attacker: X.id, defender: Y.id, tech, target, version });
      if (tech === 'zeroday') bus.emit('zeroDay', { attacker: X.id, defender: Y.id, target });
    }
  } else {
    if (attackTech) X.w[attackTech] *= R.weightOnFailure;
    bus.emit('blocked', { attacker: X.id, defender: Y.id, tech, target, version, defense });
  }

  // ---- Caught: the defender notices -------------------------------------------------------
  if (caught) {
    if (attackTech) {
      Y.def[attackTech] = Math.min(R.caughtDefenseMax, Y.def[attackTech] + R.caughtDefenseGain);
      X.w[attackTech] *= R.weightOnCaught;
    }
    bus.emit('detected', { attacker: X.id, defender: Y.id, tech, target });

    // Spotted while holding a machine: thrown out (unless persistence saves the attacker once).
    if (success && holds(X, Y, target) && info.stage !== 'utility') {
      const result = evictFoothold(X, Y, target);
      bus.emit('evicted', {
        attacker: X.id,
        defender: Y.id,
        node: target,
        by: 'detection',
        anchorSaved: result === 'anchor',
      });
    }

    // Threat intel sharing: the defender's ally hardens against what was just caught.
    if (Y.ally && attackTech) {
      const ally = getNation(state, Y.ally);
      ally.def[attackTech] = Math.min(R.allyIntelMax, ally.def[attackTech] + R.allyIntelGain);
      bus.emit('intelShared', { from: Y.id, to: ally.id, tech });
    }
  }

  // ---- A new weapon version: a well-defended technique may be reinvented -------------------
  if (attackTech && Y.def[attackTech] > R.newVersionThreshold && chance(rng, R.newVersionChance)) {
    X.ver[attackTech] += 1;
    Y.def[attackTech] *= R.newVersionDefenseFactor;
    belief[attackTech] *= R.newVersionBeliefFactor;
    X.w[attackTech] = Math.max(X.w[attackTech], R.newVersionMinWeight);
    bus.emit('newVersion', { attacker: X.id, defender: Y.id, tech, version: X.ver[attackTech] });
    bus.emit('thought', {
      nation: X.id,
      thought: { kind: 'newWeapon', tech, version: X.ver[attackTech], enemy: Y.id },
    });
  }

  // ---- "Switching tactics" thought when the favorite technique changes ---------------------
  const favorite = favoriteTech(X);
  if (X.fav && favorite !== X.fav && chance(rng, R.switchTacticsChance)) {
    bus.emit('thought', {
      nation: X.id,
      thought: { kind: 'switchTactics', from: X.fav, to: favorite },
    });
  }
  X.fav = favorite;

  // ---- Housekeeping after every resolve -----------------------------------------------------
  for (const k of ATTACK_TECHS) {
    X.w[k] = clamp(X.w[k], R.weightMin, R.weightMax);
    Y.def[k] = Math.max(R.defenseFloor, Y.def[k] * R.defenseDecay);
  }
}
