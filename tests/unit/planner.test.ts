import { describe, expect, it } from 'vitest';
import { launchAttack, listMoves } from '../../src/sim/planner';
import { makeCtx, setBeliefs } from './helpers';

describe('planner', () => {
  it('never targets an ally', () => {
    const { ctx, state, aurora, ember, nyx } = makeCtx(null, 4);
    aurora.ally = 'nyx';
    nyx.ally = 'aurora';
    for (let i = 0; i < 300; i++) {
      aurora.busy = false;
      launchAttack(ctx, aurora);
    }
    expect(state.packets.length).toBeGreaterThan(100);
    expect(state.packets.every((p) => p.defender === ember.id)).toBe(true);
  });

  it('a betrayer keeps attacking its former ally and counts down', () => {
    const { ctx, state, aurora } = makeCtx(null, 4);
    aurora.focus = 'nyx';
    aurora.focusN = 4;
    for (let i = 0; i < 4; i++) {
      aurora.busy = false;
      launchAttack(ctx, aurora);
    }
    expect(state.packets.every((p) => p.defender === 'nyx' && p.betrayal)).toBe(true);
    expect(aurora.focusN).toBe(0);
  });

  it('offers exfiltration and ransomware only when holding the crown jewels', () => {
    const { ctx, aurora, ember } = makeCtx(null, 2);
    expect(
      listMoves(ctx, aurora, ember).some((m) => m.tech === 'exfil' || m.tech === 'ransom'),
    ).toBe(false);

    aurora.held.ember = ['file', 'db'];
    const moves = listMoves(ctx, aurora, ember);
    expect(moves.map((m) => m.tech).sort()).toEqual(['exfil', 'ransom']);
    expect(moves.every((m) => m.target === 'db')).toBe(true);
  });

  it('respects segmentation: no lateral move from the file server to the crown jewels', () => {
    const { ctx, aurora, ember } = makeCtx(null, 2);
    aurora.held.ember = ['file'];
    const lateralTargets = (): string[] =>
      listMoves(ctx, aurora, ember)
        .filter((m) => ['creds', 'pth', 'privesc'].includes(m.tech))
        .map((m) => m.target);

    expect(lateralTargets()).toContain('db');
    ember.seg = 5;
    expect(lateralTargets()).not.toContain('db');
    expect(lateralTargets()).toContain('dc');
  });

  it('does not offer persistence on an already anchored machine', () => {
    const { ctx, aurora, ember } = makeCtx(null, 2);
    aurora.held.ember = ['mail'];
    aurora.anch.push('ember:mail');
    expect(listMoves(ctx, aurora, ember).some((m) => m.tech === 'persist')).toBe(false);
  });

  // Run many fresh games where the attacker sits on the file server and believes the key
  // machines are very well defended: the zero-day rule should fire sometimes.
  function zeroDayTrials(alreadyUsed: boolean) {
    const launched: { tech: string; target: string }[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const { ctx, state, aurora, ember } = makeCtx(null, seed);
      aurora.ally = 'nyx'; // keep the target fixed: Ember
      aurora.held.ember = ['file'];
      aurora.zero = alreadyUsed;
      setBeliefs(aurora, 'ember', 0.95);
      ember.honey = 0;
      launchAttack(ctx, aurora);
      const p = state.packets[0];
      if (p) launched.push({ tech: p.tech, target: p.target });
    }
    return launched;
  }

  it('uses the zero-day only on dc/db, and sometimes', () => {
    const zero = zeroDayTrials(false).filter((p) => p.tech === 'zeroday');
    expect(zero.length).toBeGreaterThan(10);
    expect(zero.every((p) => p.target === 'dc' || p.target === 'db')).toBe(true);
  });

  it('never uses the zero-day twice in one match', () => {
    const zero = zeroDayTrials(true).filter((p) => p.tech === 'zeroday');
    expect(zero).toHaveLength(0);
  });
});
