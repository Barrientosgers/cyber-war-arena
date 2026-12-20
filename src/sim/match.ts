// Match and season flow (B6.5, B6.11): choosing doctrines, winning, resetting the board,
// crowning a season champion, and the prediction game.

import { DOCTRINE_KEYS } from './data/doctrines';
import { getNation, leader, clamp } from './nation';
import { pick, weightedPick } from './rng';
import type { KillStep, Nation, SimContext } from './types';

/** Every nation picks its doctrine for the match, weighted by what has worked before. */
export function chooseDoctrines(ctx: SimContext): void {
  for (const nation of ctx.state.nations) {
    nation.doc = weightedPick(ctx.rng, nation.docW, DOCTRINE_KEYS);
  }
}

/** Tell listeners a match is starting and which doctrine each nation chose. */
export function announceMatch(ctx: SimContext): void {
  ctx.bus.emit('matchStarted', {});
  for (const nation of ctx.state.nations) {
    ctx.bus.emit('doctrineChosen', { nation: nation.id, doctrine: nation.doc });
  }
}

/** Clear holdings and temporary defenses. Learned weights, defenses and beliefs are kept. */
export function resetBoard(ctx: SimContext): void {
  for (const x of ctx.state.nations) {
    x.anch = [];
    x.zero = false;
    x.busy = false;
    x.honey = 0;
    x.seg = 0;
    x.backup = false;
    for (const y of ctx.state.nations) {
      x.held[y.id] = [];
      x.path[y.id] = [];
    }
  }
}

/** The winner's route, keeping each machine's most recent step, ending at the crown jewels. */
export function buildKillChain(winner: Nation, loser: Nation, how: 'exfil' | 'ransom'): KillStep[] {
  const seen = new Set<string>();
  const steps: KillStep[] = [];
  const path = winner.path[loser.id];
  for (let i = path.length - 1; i >= 0; i--) {
    const step = path[i] as KillStep;
    if (!seen.has(step.node)) {
      seen.add(step.node);
      steps.unshift(step);
    }
  }
  steps.push({ node: 'db', tech: how });
  return steps;
}

export function winMatch(
  ctx: SimContext,
  winner: Nation,
  loser: Nation,
  how: 'exfil' | 'ransom',
): void {
  const { state, cfg, bus } = ctx;
  const A = cfg.aftermath;
  const steps = buildKillChain(winner, loser, how);

  winner.wins += 1;
  state.packets = [];
  for (const n of state.nations) n.busy = false;
  state.phase = 'intermission';
  state.phaseTimer = cfg.intermissionSeconds;
  state.lastResult = { winner: winner.id, loser: loser.id, how, steps };

  // Doctrines that win get chosen more often; the loser's doctrine less often.
  winner.docW[winner.doc] = Math.min(A.doctrineWinMax, winner.docW[winner.doc] * A.doctrineWinGain);
  loser.docW[loser.doc] = Math.max(A.doctrineLossMin, loser.docW[loser.doc] * A.doctrineLossFactor);

  bus.emit('matchWon', {
    winner: winner.id,
    loser: loser.id,
    how,
    doctrine: winner.doc,
    steps,
  });

  // The loser learns how it lost: it hardens against the first step of the winning path.
  const first = steps[0] as KillStep;
  bus.emit('thought', {
    nation: loser.id,
    thought: { kind: 'lostMatch', tech: first.tech, node: first.node },
  });
  if (first.tech !== 'zeroday') {
    loser.def[first.tech] = clamp(loser.def[first.tech] + A.loserLearning, 0, A.loserLearningMax);
  }

  // The viewer's prediction, if there was one.
  const prediction = state.prediction;
  if (prediction.pick) {
    prediction.total += 1;
    const correct = prediction.pick === winner.id;
    if (correct) {
      prediction.correct += 1;
      prediction.streak += 1;
    } else {
      prediction.streak = 0;
    }
    bus.emit('predictionResolved', {
      pick: prediction.pick,
      winner: winner.id,
      correct,
      streak: prediction.streak,
    });
    prediction.pick = null;
  }
}

/** After the intermission: reset the board, maybe crown a champion, and start the next match. */
export function startNextMatch(ctx: SimContext): void {
  const { state, rng, cfg, bus } = ctx;
  resetBoard(ctx);
  state.clock = 0;
  state.lastResult = null;
  state.phase = 'playing';
  state.phaseTimer = 0;

  if (state.match >= cfg.seasonLength) {
    // Season over: the nation with the most wins is champion (ties are broken by the seeded RNG).
    const best = Math.max(...state.nations.map((n) => n.wins));
    const champion = pick(
      rng,
      state.nations.filter((n) => n.wins === best),
    );
    state.champions.unshift({
      season: state.season,
      nation: champion.id,
      wins: champion.wins,
      doctrine: champion.doc,
    });
    bus.emit('seasonWon', { champion: champion.id, wins: champion.wins, doctrine: champion.doc });
    state.phase = 'champion';
    state.phaseTimer = cfg.championSeconds;
    state.season += 1;
    state.match = 1;
    for (const n of state.nations) {
      n.wins = 0;
      n.ally = null;
    }
  } else {
    state.match += 1;
  }

  // An alliance ends when its reason is gone: no leader, or one of the allies is the leader.
  const allied = state.nations.find((n) => n.ally !== null);
  const top = leader(state);
  if (allied && allied.ally && (!top || top === allied || top.id === allied.ally)) {
    const partner = getNation(state, allied.ally);
    allied.ally = null;
    partner.ally = null;
    bus.emit('allianceEnded', { a: allied.id, b: partner.id });
    bus.emit('thought', { nation: allied.id, thought: { kind: 'allianceOver' } });
  }

  chooseDoctrines(ctx);
  announceMatch(ctx);
}

/** The viewer picks a winner. Allowed only early in a match. Returns true if accepted. */
export function setPrediction(ctx: SimContext, nationId: Nation['id']): boolean {
  const { state, cfg } = ctx;
  if (state.phase !== 'playing' || state.clock >= cfg.predictionWindow) return false;
  state.prediction.pick = nationId;
  return true;
}
