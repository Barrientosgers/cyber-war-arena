import { describe, expect, it } from 'vitest';
import { evaluate, runBalance } from '../../training/balance-report';

const options = { baseSeed: 1000, seasons: 3, flagSeconds: 180, abortSeconds: 1000 };

describe('balance runner', () => {
  it('two runs with the same seed give exactly the same statistics', () => {
    const a = runBalance(options);
    const b = runBalance(options);
    expect(a.matches).toBeGreaterThan(10);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('a different base seed gives different statistics', () => {
    const a = runBalance(options);
    const b = runBalance({ ...options, baseSeed: 2000 });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it('evaluate() reports all six B10.2 balance rules', () => {
    expect(evaluate(runBalance(options))).toHaveLength(6);
  });

  // The same run as `npm run balance` (43 seasons, ~300 matches). It is deterministic and fast,
  // so it is safe to run on every `npm run check`.
  it('all balance checks pass on the full 300-match run', () => {
    const stats = runBalance({ baseSeed: 1000, seasons: 43, flagSeconds: 180, abortSeconds: 1000 });
    const failed = evaluate(stats).filter((c) => !c.pass);
    expect(failed.map((c) => `${c.name}: ${c.value}`)).toEqual([]);
    expect(stats.matches).toBeGreaterThanOrEqual(300);
  });
});
