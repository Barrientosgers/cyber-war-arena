import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { resolveAttack } from '../../src/sim/resolve';
import { makeCtx, packet, types } from './helpers';

const DECAY = CONFIG.resolve.defenseDecay;

// Dice order inside resolveAttack: [attack cooldown, success roll, caught roll, ...extra chances].
// 0 = "yes, the chance happens", 0.999 = "no".
const SUCCESS_NOT_CAUGHT = [0.5, 0, 0.999];
const FAIL_NOT_CAUGHT = [0.5, 0.999, 0.999];
const SUCCESS_AND_CAUGHT = [0.5, 0, 0];

describe('resolveAttack', () => {
  it('success: attacker holds the machine, weight and belief update, breach event', () => {
    const { ctx, aurora, ember, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.held.ember).toEqual(['mail']);
    expect(aurora.path.ember).toEqual([{ node: 'mail', tech: 'phish' }]);
    expect(aurora.w.phish).toBeCloseTo(1 * 1.18);
    expect(aurora.bel.ember.phish).toBeCloseTo(0.15 * 0.75);
    expect(aurora.def.phish).toBeCloseTo(0.07); // learning by doing
    expect(types(events)).toContain('breach');
    expect(ember.held.aurora).toEqual([]);
  });

  it('failure: blocked, weight down, belief up, defender observed it', () => {
    const { ctx, aurora, ember, events } = makeCtx(FAIL_NOT_CAUGHT);
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.held.ember).toEqual([]);
    expect(aurora.w.phish).toBeCloseTo(0.92);
    expect(aurora.bel.ember.phish).toBeCloseTo(0.15 + 0.85 * 0.25);
    expect(ember.obs.phish).toBe(1);
    expect(types(events)).toContain('blocked');
  });

  it('caught: defender learns, attacker weight drops, DETECTED, and the foothold is evicted', () => {
    const { ctx, aurora, ember, events } = makeCtx(SUCCESS_AND_CAUGHT);
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(types(events)).toEqual(expect.arrayContaining(['breach', 'detected', 'evicted']));
    expect(aurora.held.ember).toEqual([]);
    expect(aurora.path.ember).toEqual([]);
    expect(ember.def.phish).toBeGreaterThan(0.1);
    // 1 * 1.18 (success) * 0.86 (caught)
    expect(aurora.w.phish).toBeCloseTo(1.18 * 0.86);
    const evicted = events.find((e) => e.type === 'evicted');
    expect(evicted && 'anchorSaved' in evicted && evicted.anchorSaved).toBe(false);
  });

  it('persistence saves the attacker exactly once', () => {
    const { ctx, aurora, events } = makeCtx([...SUCCESS_AND_CAUGHT, 0.5, 0, 0]);
    aurora.anch.push('ember:mail');
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.held.ember).toEqual(['mail']); // kept
    expect(aurora.anch).toEqual([]); // anchor used up
    const first = events.find((e) => e.type === 'evicted');
    expect(first && 'anchorSaved' in first && first.anchorSaved).toBe(true);

    // The second time there is no anchor, so the attacker is evicted for real.
    ctx.state.nations.find((n) => n.id === 'aurora')!.held.ember = [];
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.held.ember).toEqual([]);
  });

  it('honeypot: attacker hits the decoy, defender learns, no breach', () => {
    const { ctx, aurora, ember, events } = makeCtx([0.5]);
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail', { honeypot: true }));
    expect(types(events)).toEqual(['honeypotTrap']);
    expect(aurora.held.ember).toEqual([]);
    expect(ember.def.phish).toBeCloseTo(0.15);
    expect(ember.obs.phish).toBe(1);
    expect(aurora.w.phish).toBeCloseTo(0.85);
    expect(aurora.cd).toBeGreaterThan(1.2);
    expect(ember.dw.honeypot).toBeCloseTo(1.25);
  });

  it('exfiltration wins the match', () => {
    const { ctx, state, aurora, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    aurora.held.ember = ['file', 'db'];
    aurora.path.ember = [
      { node: 'file', tech: 'creds' },
      { node: 'db', tech: 'privesc' },
    ];
    resolveAttack(ctx, packet('aurora', 'ember', 'exfil', 'db'));
    expect(aurora.wins).toBe(1);
    expect(state.phase).toBe('intermission');
    expect(types(events)).toContain('matchWon');
    expect(state.lastResult?.how).toBe('exfil');
  });

  it('backups beat ransomware', () => {
    const { ctx, state, aurora, ember, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    aurora.held.ember = ['db'];
    ember.backup = true;
    resolveAttack(ctx, packet('aurora', 'ember', 'ransom', 'db'));
    expect(state.phase).toBe('playing');
    expect(aurora.wins).toBe(0);
    expect(types(events)).toContain('ransomRestored');
    expect(aurora.bel.ember.ransom).toBeCloseTo(0.95);
    expect(ember.dw.backup).toBeCloseTo(1.3);
  });

  it('ransomware without backups wins', () => {
    const { ctx, state, aurora, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    aurora.held.ember = ['db'];
    resolveAttack(ctx, packet('aurora', 'ember', 'ransom', 'db'));
    expect(state.phase).toBe('intermission');
    expect(state.lastResult?.how).toBe('ransom');
    expect(types(events)).toContain('matchWon');
  });

  it('evasion blinds the defender strongest defense', () => {
    const { ctx, ember, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    ember.def.spray = 0.5;
    resolveAttack(ctx, packet('aurora', 'ember', 'evade', 'mail'));
    expect(ember.def.spray).toBeCloseTo(0.5 * 0.72 * DECAY); // blinded, then the normal decay
    expect(types(events)).toContain('evasion');
  });

  it('persistence plants an anchor', () => {
    const { ctx, aurora, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    aurora.held.ember = ['mail'];
    resolveAttack(ctx, packet('aurora', 'ember', 'persist', 'mail'));
    expect(aurora.anch).toEqual(['ember:mail']);
    expect(types(events)).toContain('persistence');
  });

  it('a well defended technique can become a new version (7% chance)', () => {
    const { ctx, aurora, ember, events } = makeCtx([0.5, 0, 0.999, 0]);
    ember.def.phish = 0.8;
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.ver.phish).toBe(2);
    expect(ember.def.phish).toBeCloseTo(0.4 * DECAY);
    expect(aurora.w.phish).toBeGreaterThanOrEqual(1.6);
    expect(types(events)).toContain('newVersion');
  });

  it('no new version when the defense is weak', () => {
    const { ctx, aurora } = makeCtx([0.5, 0, 0.999, 0]);
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.ver.phish).toBe(1);
  });

  it('intel sharing: the defender ally hardens when an attack is caught', () => {
    const { ctx, ember, nyx, events } = makeCtx(SUCCESS_AND_CAUGHT);
    ember.ally = 'nyx';
    nyx.ally = 'ember';
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(nyx.def.phish).toBeCloseTo(0.11);
    expect(types(events)).toContain('intelShared');
  });

  it('zero-day ignores defenses, sets the once-per-match flag and emits zeroDay', () => {
    const { ctx, aurora, ember, events } = makeCtx(SUCCESS_NOT_CAUGHT);
    aurora.held.ember = ['file'];
    ember.def.creds = 0.9;
    resolveAttack(ctx, packet('aurora', 'ember', 'zeroday', 'dc', { from: 'file' }));
    expect(aurora.zero).toBe(true);
    expect(aurora.held.ember).toContain('dc');
    expect(ember.def.zeroday).toBe(0);
    expect(types(events)).toContain('zeroDay');
  });

  it('betrayal gives a success bonus', () => {
    // phish base .45 * (1 - .7*.05) = .434; a roll of .5 fails normally but succeeds with +.12 (.554)
    const normal = makeCtx([0.5, 0.5, 0.999]);
    resolveAttack(normal.ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(normal.aurora.held.ember).toEqual([]);
    const betray = makeCtx([0.5, 0.5, 0.999]);
    resolveAttack(betray.ctx, packet('aurora', 'ember', 'phish', 'mail', { betrayal: true }));
    expect(betray.aurora.held.ember).toEqual(['mail']);
  });

  it('every resolve clamps weights and decays the defender', () => {
    const { ctx, aurora, ember } = makeCtx(FAIL_NOT_CAUGHT);
    aurora.w.spray = 100;
    ember.def.pth = 0.5;
    resolveAttack(ctx, packet('aurora', 'ember', 'phish', 'mail'));
    expect(aurora.w.spray).toBe(20);
    expect(ember.def.pth).toBeCloseTo(0.5 * DECAY);
  });
});
