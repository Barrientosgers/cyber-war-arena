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

  // Enabled once the balance numbers are approved (see docs/PROGRESS.md, Phase 2).
  it.todo('all balance checks pass on a reduced run (the full 300-match run is `npm run balance`)');
});
