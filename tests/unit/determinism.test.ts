import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/sim/engine';
import type { SimEvent } from '../../src/sim/events';

function playLog(seed: number, matches: number): SimEvent[] {
  const engine = new Engine({ seed });
  const log: SimEvent[] = [];
  engine.bus.onAny((e) => log.push(e));
  engine.begin();
  for (let i = 0; i < matches; i++) {
    engine.runMatch(2000);
    engine.skipToNextMatch();
  }
  return log;
}

describe('determinism', () => {
  it('the same seed produces identical event logs for full matches', () => {
    const a = playLog(2024, 2);
    const b = playLog(2024, 2);
    expect(a.length).toBeGreaterThan(100);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('different seeds produce different wars', () => {
    expect(JSON.stringify(playLog(1, 1))).not.toBe(JSON.stringify(playLog(2, 1)));
  });
});

describe('serialization', () => {
  it('save -> load -> continue matches continuing without saving', () => {
    const original = new Engine({ seed: 99 });
    original.begin();
    original.runUntil(() => false, 25); // mid-match, packets in flight

    const saved = original.serialize();
    const restored = Engine.fromJSON(saved);

    const logA: SimEvent[] = [];
    const logB: SimEvent[] = [];
    original.bus.onAny((e) => logA.push(e));
    restored.bus.onAny((e) => logB.push(e));

    original.runUntil(() => false, 120);
    restored.runUntil(() => false, 120);

    expect(logA.length).toBeGreaterThan(50);
    expect(JSON.stringify(logB)).toBe(JSON.stringify(logA));
    expect(restored.serialize()).toBe(original.serialize());
  });

  it('the state is plain JSON (round trips unchanged)', () => {
    const engine = new Engine({ seed: 5 });
    engine.runUntil(() => false, 10);
    const json = engine.serialize();
    expect(JSON.stringify(JSON.parse(json))).toBe(json);
  });
});
