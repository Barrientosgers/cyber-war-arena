import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/sim/engine';
import { startNextMatch, winMatch } from '../../src/sim/match';
import { makeCtx, types } from './helpers';

describe('match flow', () => {
  it('a win resets the board but keeps what was learned', () => {
    const { ctx, state, aurora, ember } = makeCtx(null, 6);
    aurora.held.ember = ['file', 'db'];
    aurora.path.ember = [
      { node: 'file', tech: 'creds' },
      { node: 'db', tech: 'privesc' },
    ];
    aurora.w.phish = 7;
    aurora.bel.ember.pth = 0.6;
    ember.def.spray = 0.4;
    ember.backup = true;
    ember.honey = 5;
    aurora.anch.push('ember:file');

    winMatch(ctx, aurora, ember, 'exfil');
    expect(state.phase).toBe('intermission');
    startNextMatch(ctx);

    expect(state.phase).toBe('playing');
    expect(state.match).toBe(2);
    expect(state.clock).toBe(0);
    expect(aurora.held.ember).toEqual([]);
    expect(aurora.path.ember).toEqual([]);
    expect(aurora.anch).toEqual([]);
    expect(ember.backup).toBe(false);
    expect(ember.honey).toBe(0);
    // learning carries over
    expect(aurora.wins).toBe(1);
    expect(aurora.w.phish).toBe(7);
    expect(aurora.bel.ember.pth).toBe(0.6);
    expect(ember.def.spray).toBeCloseTo(0.4);
  });

  it('the loser hardens against the first step of the winning path', () => {
    const { ctx, aurora, ember } = makeCtx(null, 6);
    aurora.held.ember = ['mail', 'db'];
    aurora.path.ember = [
      { node: 'mail', tech: 'phish' },
      { node: 'db', tech: 'privesc' },
    ];
    winMatch(ctx, aurora, ember, 'exfil');
    expect(ember.def.phish).toBeCloseTo(0.05 + 0.1);
  });

  it('winning raises the winner doctrine weight and lowers the loser doctrine weight', () => {
    const { ctx, aurora, ember } = makeCtx(null, 6);
    aurora.held.ember = ['db'];
    aurora.path.ember = [{ node: 'db', tech: 'privesc' }];
    winMatch(ctx, aurora, ember, 'ransom');
    expect(aurora.docW.blitz).toBeCloseTo(1.3);
    expect(ember.docW.blitz).toBeCloseTo(0.8);
  });

  it('the kill chain keeps each machine once and ends at the crown jewels', () => {
    const { ctx, state, aurora, ember } = makeCtx(null, 6);
    aurora.held.ember = ['mail', 'file', 'db'];
    aurora.path.ember = [
      { node: 'mail', tech: 'phish' },
      { node: 'file', tech: 'creds' },
      { node: 'db', tech: 'privesc' },
    ];
    winMatch(ctx, aurora, ember, 'exfil');
    expect(state.lastResult?.steps.at(-1)).toEqual({ node: 'db', tech: 'exfil' });
    expect(state.lastResult?.steps[0]).toEqual({ node: 'mail', tech: 'phish' });
  });

  it('a season lasts 7 matches, then a champion is crowned and wins reset', () => {
    const engine = new Engine({ seed: 3 });
    const events: string[] = [];
    engine.bus.onAny((e) => events.push(e.type));
    engine.begin();
    for (let i = 0; i < 7; i++) {
      expect(engine.runMatch(2000)).toBe(true);
      engine.skipToNextMatch();
    }
    expect(events.filter((t) => t === 'matchWon')).toHaveLength(7);
    expect(events.filter((t) => t === 'seasonWon')).toHaveLength(1);
    const s = engine.state;
    expect(s.season).toBe(2);
    expect(s.match).toBe(1);
    expect(s.champions).toHaveLength(1);
    expect(s.nations.every((n) => n.wins === 0)).toBe(true);
    expect(s.champions[0]?.wins).toBeGreaterThanOrEqual(3); // 7 wins split 3 ways: the best has >= 3
  });

  it('prediction window: accepted early, rejected late, and resolved when the match ends', () => {
    const { ctx, state, aurora, ember, events } = makeCtx(null, 6);
    expect(ctx.state.prediction.pick).toBeNull();
    const engine = new Engine({ seed: 5 });
    expect(engine.predict('aurora')).toBe(true);
    engine.runMatch(2000);
    expect(engine.state.prediction.total).toBe(1);
    expect(engine.state.prediction.pick).toBeNull();

    const late = new Engine({ seed: 5 });
    late.runUntil(() => false, 13);
    expect(late.predict('aurora')).toBe(false);

    // direct check of streak logic
    state.prediction.pick = 'aurora';
    aurora.held.ember = ['db'];
    aurora.path.ember = [{ node: 'db', tech: 'privesc' }];
    winMatch(ctx, aurora, ember, 'exfil');
    expect(state.prediction).toMatchObject({ correct: 1, total: 1, streak: 1 });
    expect(types(events)).toContain('predictionResolved');
  });
});

describe('engine reset', () => {
  it('starts a fresh game with the new seed and no learning', () => {
    const engine = new Engine({ seed: 1 });
    engine.begin();
    engine.runMatch(2000);
    expect(engine.state.nations.some((n) => n.wins > 0)).toBe(true);

    engine.reset(77);
    expect(engine.state.seed).toBe(77);
    expect(engine.state.season).toBe(1);
    expect(engine.state.match).toBe(1);
    expect(engine.state.phase).toBe('playing');
    expect(engine.state.champions).toEqual([]);
    expect(engine.state.nations.every((n) => n.wins === 0)).toBe(true);

    // Same seed as a brand-new engine -> the same war.
    const fresh = new Engine({ seed: 77 });
    engine.runUntil(() => false, 20);
    fresh.runUntil(() => false, 20);
    expect(engine.serialize()).toBe(fresh.serialize());
  });
});
