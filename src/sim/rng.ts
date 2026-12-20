// Seeded random numbers. The whole simulation draws from ONE generator, so the same seed
// plus the same settings always replays the exact same war.
//
// Mentor note: "mulberry32" is a tiny generator (a few lines) with a single 32-bit state number.
// Because the state is just one number, saving and restoring a game is trivial.

/** Anything that can hand out numbers in [0, 1). Tests pass in scripted fakes. */
export interface Random {
  next(): number;
}

export class Rng implements Random {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /** The current internal state (saved with the game). */
  get state(): number {
    return this.s;
  }

  set state(value: number) {
    this.s = value >>> 0;
  }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** True with probability p. */
export function chance(rng: Random, p: number): boolean {
  return rng.next() < p;
}

/** A uniformly random item from a non-empty list. */
export function pick<T>(rng: Random, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick() needs a non-empty list');
  return items[Math.floor(rng.next() * items.length)] as T;
}

/**
 * Weighted pick, returning an index. Bigger weight = more likely.
 * Walk the list subtracting weights from a random "ticket" until it runs out.
 */
export function weightedIndex(rng: Random, weights: readonly number[]): number {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let ticket = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    ticket -= weights[i] as number;
    if (ticket <= 0) return i;
  }
  return weights.length - 1;
}

/** Weighted pick of a key, where `weights[key]` is the weight of each option. */
export function weightedPick<K extends string>(
  rng: Random,
  weights: Record<K, number>,
  options: readonly K[],
): K {
  const index = weightedIndex(
    rng,
    options.map((key) => weights[key]),
  );
  return options[index] as K;
}

/**
 * Softmax pick: turn scores into probabilities with exp(score / temperature).
 * A LOW temperature almost always picks the best score; a HIGH one picks nearly at random.
 * Subtracting the max score first keeps the numbers from overflowing.
 */
export function softmaxIndex(rng: Random, scores: readonly number[], temperature: number): number {
  const best = Math.max(...scores);
  const weights = scores.map((score) => Math.exp((score - best) / temperature));
  return weightedIndex(rng, weights);
}
