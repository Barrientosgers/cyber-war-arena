import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { Engine } from '../../src/sim/engine';
import { Momentum } from '../../src/ui/scoreboard';
import { canPick, predictionText } from '../../src/ui/prediction';

describe('prediction helpers', () => {
  it('picks are open only after the war starts and during the first 12 seconds', () => {
    const engine = new Engine({ seed: 1 });
    expect(canPick(engine.state, CONFIG, false)).toBe(false); // intro still showing
    expect(canPick(engine.state, CONFIG, true)).toBe(true);
    engine.state.clock = 12;
    expect(canPick(engine.state, CONFIG, true)).toBe(false);
  });

  it('the text explains the window, then shows the record', () => {
    const engine = new Engine({ seed: 1 });
    expect(predictionText(engine.state, CONFIG, false)).toMatch(
      /Predict the winner in the first 12 seconds/,
    );
    expect(predictionText(engine.state, CONFIG, true)).toMatch(/Pick a winner now/);
    engine.state.prediction = { pick: null, correct: 2, total: 3, streak: 1 };
    expect(predictionText(engine.state, CONFIG, true)).toBe('Your picks: 2 of 3 right · streak 1');
  });
});

describe('momentum', () => {
  it('rises with breaches, falls with evictions, decays over time and stays within 0..1', () => {
    const engine = new Engine({ seed: 1 });
    const momentum = new Momentum(engine);
    expect(momentum.level('aurora')).toBeCloseTo(0.5);

    engine.bus.emit('breach', {
      attacker: 'aurora',
      defender: 'ember',
      tech: 'phish',
      target: 'mail',
      version: 1,
    });
    engine.bus.emit('breach', {
      attacker: 'aurora',
      defender: 'ember',
      tech: 'creds',
      target: 'file',
      version: 1,
    });
    const high = momentum.level('aurora');
    expect(high).toBeGreaterThan(0.6);
    expect(high).toBeLessThanOrEqual(1);

    engine.bus.emit('evicted', {
      attacker: 'nyx',
      defender: 'ember',
      node: 'mail',
      by: 'hunt',
      anchorSaved: false,
    });
    expect(momentum.level('nyx')).toBeLessThan(0.5);
    expect(momentum.level('nyx')).toBeGreaterThanOrEqual(0);

    momentum.decay(60);
    expect(Math.abs(momentum.level('aurora') - 0.5)).toBeLessThan(Math.abs(high - 0.5));
    momentum.reset();
    expect(momentum.level('aurora')).toBeCloseTo(0.5);
  });
});
