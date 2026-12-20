// The defender's brain (B6.9): pick one defensive action, weighted by what the nation has learned
// to favor and by how much danger it is in.

import { cfgFor } from './agents';
import { DEFENSE_KEYS } from './data/defenses';
import { DOCTRINES } from './data/doctrines';
import { ENTRY_TECHS, FAVORITE_TECHS } from './data/techniques';
import { evictFoothold, holds, progress, rivalsOf } from './nation';
import { chance, pick, weightedPick } from './rng';
import type { DefenseKey, Nation, SimContext } from './types';

/** Which defensive actions are possible right now? */
export function availableDefenses(ctx: SimContext, defender: Nation): DefenseKey[] {
  const foes = rivalsOf(ctx.state, defender);
  const ok: Record<DefenseKey, boolean> = {
    patch: true,
    hunt: foes.some((x) => x.held[defender.id].length > 0),
    honeypot: defender.honey <= 0,
    segment: defender.seg <= 0 && foes.some((x) => holds(x, defender, 'file')),
    rotate: foes.some((x) =>
      x.path[defender.id].some((s) => s.tech === 'creds' || s.tech === 'pth'),
    ),
    backup:
      !defender.backup && foes.some((x) => holds(x, defender, 'dc') || holds(x, defender, 'file')),
  };
  return DEFENSE_KEYS.filter((k) => ok[k]);
}

/** The action weights after doctrine and danger adjustments. */
export function defenseWeights(ctx: SimContext, defender: Nation): Record<DefenseKey, number> {
  const D = cfgFor(ctx, defender.id).defender;
  const foes = rivalsOf(ctx.state, defender);
  const weights = { ...defender.dw };
  if (D.huntDoublers.includes(defender.doc)) weights.hunt *= 2;

  // Threat = the most progress any enemy has made inside this network.
  const threat = Math.max(0, ...foes.map((x) => progress(x, defender)));
  const anyoneInside = foes.some((x) => x.held[defender.id].length > 0);
  if (threat >= D.emergencyThreat) {
    // Emergency mode: someone is deep inside, so act on the real threat.
    weights.rotate *= D.emergencyRotate;
    weights.segment *= D.emergencySegment;
    weights.backup *= D.emergencyBackup;
    weights.hunt *= D.emergencyHunt;
  } else if (!anyoneInside) {
    weights.patch *= D.calmPatch;
    weights.honeypot *= D.calmHoneypot;
  }
  return weights;
}

export function defend(ctx: SimContext, defender: Nation): void {
  const { state, rng, bus } = ctx;
  const cfg = cfgFor(ctx, defender.id);
  const D = cfg.defender;
  const doctrine = DOCTRINES[defender.doc];
  defender.dcd = (D.cooldownBase + rng.next()) / doctrine.defenseSpeed;

  const foes = rivalsOf(state, defender);
  const intruders = foes.filter((x) => x.held[defender.id].length > 0);
  const options = availableDefenses(ctx, defender);
  const action = weightedPick(rng, defenseWeights(ctx, defender), options);

  if (action === 'patch') {
    // Harden against the techniques seen most often, and slightly against every entry technique.
    const mostSeen = [...FAVORITE_TECHS].sort((p, q) => defender.obs[q] - defender.obs[p]);
    const top = mostSeen.slice(0, D.patchTopCount);
    for (const k of top) defender.def[k] = Math.min(D.patchMax, defender.def[k] + D.patchTopGain);
    for (const k of ENTRY_TECHS) {
      defender.def[k] = Math.min(D.patchMax, defender.def[k] + D.patchEntryGain);
    }
    defender.dw.patch = Math.max(D.patchWeightMin, defender.dw.patch * D.patchWeightDecay);
    const first = top[0];
    if (first && defender.obs[first] > D.patchThoughtMinObs && chance(rng, D.patchThoughtChance)) {
      bus.emit('thought', { nation: defender.id, thought: { kind: 'hardening', tech: first } });
    }
  } else if (action === 'hunt') {
    const intruder = pick(rng, intruders);
    const node = pick(rng, intruder.held[defender.id]);
    bus.emit('huntStarted', { nation: defender.id, target: intruder.id, node });
    if (chance(rng, D.huntBase + doctrine.hunt)) {
      const result = evictFoothold(intruder, defender, node);
      defender.dw.hunt = Math.min(
        cfg.resolve.defenseWeightMax,
        defender.dw.hunt * D.huntWeightOnSuccess,
      );
      bus.emit('evicted', {
        attacker: intruder.id,
        defender: defender.id,
        node,
        by: 'hunt',
        anchorSaved: result === 'anchor',
      });
      if (chance(rng, D.huntThoughtChance)) {
        bus.emit('thought', {
          nation: defender.id,
          thought: {
            kind: 'huntFound',
            attacker: intruder.id,
            node,
            persistenceRemoved: result === 'anchor',
          },
        });
      }
    } else {
      defender.dw.hunt = Math.max(D.huntWeightMin, defender.dw.hunt * D.huntWeightOnFailure);
    }
  } else if (action === 'honeypot') {
    defender.honey = D.honeypotSeconds;
    bus.emit('honeypotDeployed', { nation: defender.id });
    if (chance(rng, D.honeypotThoughtChance)) {
      bus.emit('thought', { nation: defender.id, thought: { kind: 'honeypotPlan' } });
    }
  } else if (action === 'segment') {
    defender.seg = D.segmentSeconds;
    bus.emit('segmented', { nation: defender.id });
    bus.emit('thought', { nation: defender.id, thought: { kind: 'segmentPlan' } });
    defender.dw.segment = Math.min(
      cfg.resolve.defenseWeightMax,
      defender.dw.segment * D.segmentWeightGain,
    );
  } else if (action === 'rotate') {
    // New credentials make every stolen password or hash worthless.
    let evicted = 0;
    for (const x of foes) {
      const stolen = x.path[defender.id].filter((s) => s.tech === 'creds' || s.tech === 'pth');
      for (const step of stolen) {
        if (holds(x, defender, step.node)) {
          const result = evictFoothold(x, defender, step.node);
          evicted += 1;
          bus.emit('evicted', {
            attacker: x.id,
            defender: defender.id,
            node: step.node,
            by: 'rotate',
            anchorSaved: result === 'anchor',
          });
        }
      }
    }
    // Rotating is disruptive: the defender's own attacks are delayed.
    defender.cd += D.rotateAttackDelay;
    if (evicted > 0) {
      defender.dw.rotate = Math.min(
        cfg.resolve.defenseWeightMax,
        defender.dw.rotate * D.rotateWeightGain,
      );
    }
    bus.emit('credentialsRotated', { nation: defender.id, evicted });
  } else {
    defender.backup = true;
    bus.emit('backupTaken', { nation: defender.id });
    bus.emit('thought', { nation: defender.id, thought: { kind: 'backupPlan' } });
  }
}
