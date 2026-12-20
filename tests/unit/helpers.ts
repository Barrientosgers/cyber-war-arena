// Shared test helpers: a scripted random source and a ready-made simulation context.

import { CONFIG } from '../../src/sim/config';
import { createInitialState } from '../../src/sim/engine';
import { EventBus } from '../../src/sim/events';
import type { SimEvent } from '../../src/sim/events';
import { getNation } from '../../src/sim/nation';
import { Rng } from '../../src/sim/rng';
import type { Random } from '../../src/sim/rng';
import type { AttackTechKey, NodeId, Packet, SimContext, TechKey } from '../../src/sim/types';

/** A fake random source that returns the given numbers in order, then `fallback` forever.
 *  The fallback 0.999 means "every chance roll fails", so tests only force what they care about. */
export function scripted(values: number[], fallback = 0.999): Random {
  let i = 0;
  return { next: () => (i < values.length ? (values[i++] as number) : fallback) };
}

/** A fresh game and context. Pass `rolls` to script the dice, or omit to use the real seeded RNG. */
export function makeCtx(rolls: number[] | null = null, seed = 1) {
  const real = new Rng(seed);
  const state = createInitialState(seed, CONFIG, real);
  const events: SimEvent[] = [];
  const bus = new EventBus(() => ({ season: state.season, match: state.match, time: state.clock }));
  bus.onAny((e) => events.push(e));
  // Blitz has no stealth bonus and no hunt bonus, which keeps the maths in tests simple.
  for (const n of state.nations) n.doc = 'blitz';
  const ctx: SimContext = { state, rng: rolls ? scripted(rolls) : real, cfg: CONFIG, bus };
  return {
    ctx,
    state,
    events,
    aurora: getNation(state, 'aurora'),
    ember: getNation(state, 'ember'),
    nyx: getNation(state, 'nyx'),
  };
}

export function packet(
  attacker: 'aurora' | 'ember' | 'nyx',
  defender: 'aurora' | 'ember' | 'nyx',
  tech: TechKey,
  target: NodeId,
  extra: Partial<Packet> = {},
): Packet {
  return {
    id: 1,
    attacker,
    defender,
    tech,
    target,
    honeypot: false,
    from: null,
    t: 1,
    duration: 1,
    betrayal: false,
    ...extra,
  };
}

export const types = (events: SimEvent[]): string[] => events.map((e) => e.type);

/** Set every attack-technique belief of `nation` about `rival`. */
export function setBeliefs(
  nation: { bel: Record<string, Record<AttackTechKey, number>> },
  rival: string,
  value: number,
): void {
  const beliefs = nation.bel[rival] as Record<AttackTechKey, number>;
  for (const k of Object.keys(beliefs) as AttackTechKey[]) beliefs[k] = value;
}
