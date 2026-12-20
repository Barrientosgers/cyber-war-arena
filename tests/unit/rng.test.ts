import { describe, expect, it } from 'vitest';
import { Rng, chance, pick, softmaxIndex, weightedIndex, weightedPick } from '../../src/sim/rng';
import { scripted } from './helpers';

/** Draw `times` indexes and count how often each of `size` indexes came up. */
function tally(size: number, times: number, draw: () => number): number[] {
  const counts = new Array<number>(size).fill(0);
  for (let i = 0; i < times; i++) {
    const index = draw();
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}

describe('Rng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = new Rng(123);
    const b = new Rng(123);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('stays inside [0, 1)', () => {
    const r = new Rng(9);
    for (let i = 0; i < 1000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('can save and restore its state', () => {
    const a = new Rng(5);
    a.next();
    const b = new Rng(0);
    b.state = a.state;
    expect(b.next()).toBe(a.next());
  });
});

describe('helpers', () => {
  it('chance compares against the probability', () => {
    expect(chance(scripted([0.2]), 0.3)).toBe(true);
    expect(chance(scripted([0.3]), 0.3)).toBe(false);
  });

  it('pick chooses by index', () => {
    expect(pick(scripted([0.0]), ['a', 'b', 'c'])).toBe('a');
    expect(pick(scripted([0.5]), ['a', 'b', 'c'])).toBe('b');
    expect(pick(scripted([0.99]), ['a', 'b', 'c'])).toBe('c');
  });

  it('weightedIndex follows the weights', () => {
    // weights 1:3 -> total 4; a ticket of 0.2*4=0.8 lands in the first slot, 0.5*4=2 in the second
    expect(weightedIndex(scripted([0.2]), [1, 3])).toBe(0);
    expect(weightedIndex(scripted([0.5]), [1, 3])).toBe(1);
  });

  it('weightedPick returns the key', () => {
    expect(weightedPick(scripted([0.9]), { x: 1, y: 1 }, ['x', 'y'])).toBe('y');
  });

  it('weightedIndex matches the weights over many draws', () => {
    const r = new Rng(77);
    const counts = tally(3, 20000, () => weightedIndex(r, [1, 2, 7]));
    expect(counts[2]! / 20000).toBeGreaterThan(0.67);
    expect(counts[2]! / 20000).toBeLessThan(0.73);
    expect(counts[0]! / 20000).toBeGreaterThan(0.08);
    expect(counts[0]! / 20000).toBeLessThan(0.12);
  });

  it('softmax with a low temperature almost always picks the best score', () => {
    const r = new Rng(3);
    let best = 0;
    for (let i = 0; i < 1000; i++) if (softmaxIndex(r, [0, 1, 0.2], 0.05) === 1) best++;
    expect(best).toBeGreaterThan(990);
  });

  it('softmax with a high temperature is close to uniform', () => {
    const r = new Rng(3);
    const counts = tally(2, 10000, () => softmaxIndex(r, [0, 1], 100));
    expect(Math.abs(counts[0]! - counts[1]!)).toBeLessThan(600);
  });

  it('softmax probabilities match exp(score/T)', () => {
    // scores [0, ln2*T] with T=1 -> weights 1 and 2 -> P(second)=2/3
    const r = new Rng(11);
    let second = 0;
    for (let i = 0; i < 30000; i++) if (softmaxIndex(r, [0, Math.log(2)], 1) === 1) second++;
    expect(second / 30000).toBeGreaterThan(0.65);
    expect(second / 30000).toBeLessThan(0.685);
  });
});
