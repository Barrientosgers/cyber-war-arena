import { describe, expect, it } from 'vitest';
import { availableDefenses, defend, defenseWeights } from '../../src/sim/defender';
import { makeCtx } from './helpers';

describe('defender', () => {
  it('with nobody inside only patching and honeypots are possible', () => {
    const { ctx, ember } = makeCtx();
    expect(availableDefenses(ctx, ember).sort()).toEqual(['honeypot', 'patch']);
  });

  it('honeypot is unavailable while one is active', () => {
    const { ctx, ember } = makeCtx();
    ember.honey = 3;
    expect(availableDefenses(ctx, ember)).toEqual(['patch']);
  });

  it('an intruder on the file server enables hunt, segment and backup', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['file'];
    const options = availableDefenses(ctx, ember);
    expect(options).toEqual(expect.arrayContaining(['hunt', 'segment', 'backup']));
    expect(options).not.toContain('rotate'); // no stolen credentials yet
  });

  it('rotate needs a foothold taken with creds or pth', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['file'];
    aurora.path.ember = [{ node: 'file', tech: 'creds' }];
    expect(availableDefenses(ctx, ember)).toContain('rotate');
  });

  it('segment and backup are off once active or taken', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['file'];
    ember.seg = 4;
    ember.backup = true;
    const options = availableDefenses(ctx, ember);
    expect(options).not.toContain('segment');
    expect(options).not.toContain('backup');
  });

  it('emergency weights apply at threat >= 5', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['file', 'dc']; // 2 + 3 = 5
    const w = defenseWeights(ctx, ember);
    expect(w.rotate).toBeCloseTo(2.5);
    expect(w.segment).toBeCloseTo(2);
    expect(w.backup).toBeCloseTo(3);
    expect(w.hunt).toBeCloseTo(1.5);
    expect(w.patch).toBeCloseTo(1); // no calm bonus in an emergency
  });

  it('below the threshold with someone inside there is no bonus at all', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['mail']; // threat 1
    const w = defenseWeights(ctx, ember);
    expect(w).toEqual(ember.dw);
  });

  it('calm mode boosts patch and honeypot', () => {
    const { ctx, ember } = makeCtx();
    const w = defenseWeights(ctx, ember);
    expect(w.patch).toBeCloseTo(1.6);
    expect(w.honeypot).toBeCloseTo(1.3);
  });

  it('the hunter doctrine doubles hunt weight', () => {
    const { ctx, aurora, ember } = makeCtx();
    aurora.held.ember = ['mail'];
    ember.doc = 'hunter';
    expect(defenseWeights(ctx, ember).hunt).toBeCloseTo(2);
  });

  it('patch raises the most observed technique and every entry technique', () => {
    // dice: cooldown, then the weighted pick (0 = first option = patch)
    const { ctx, ember } = makeCtx([0.5, 0]);
    ember.obs.creds = 5;
    defend(ctx, ember);
    expect(ember.def.creds).toBeCloseTo(0.05 + 0.035);
    // Phishing ties for second place on observations, so check an entry technique that is not in the top 2.
    expect(ember.def.exploit).toBeCloseTo(0.05 + 0.008);
    expect(ember.dw.patch).toBeCloseTo(0.98);
  });

  it('rotate evicts creds/pth footholds and delays the defender own attack', () => {
    // dice: cooldown, weighted pick (0.999 = last option = backup...) so force rotate by weights instead
    const { ctx, aurora, ember } = makeCtx([0.5, 0.5]);
    aurora.held.ember = ['file', 'dc'];
    aurora.path.ember = [
      { node: 'file', tech: 'creds' },
      { node: 'dc', tech: 'pth' },
    ];
    for (const k of Object.keys(ember.dw) as (keyof typeof ember.dw)[]) ember.dw[k] = 0.0001;
    ember.dw.rotate = 100;
    ember.cd = 0;
    defend(ctx, ember);
    expect(aurora.held.ember).toEqual([]);
    expect(ember.cd).toBeCloseTo(1);
  });
});
