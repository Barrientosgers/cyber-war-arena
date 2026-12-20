import { describe, expect, it } from 'vitest';
import { diplomacyTick } from '../../src/sim/diplomacy';
import { launchAttack } from '../../src/sim/planner';
import { makeCtx, types } from './helpers';

describe('diplomacy', () => {
  it('forms an alliance against the leader (match >= 2)', () => {
    const { ctx, state, aurora, ember, nyx, events } = makeCtx([0]);
    state.match = 2;
    aurora.wins = 2;
    diplomacyTick(ctx);
    expect(types(events)).toContain('allianceFormed');
    expect(ember.ally).toBe('nyx');
    expect(nyx.ally).toBe('ember');
    expect(aurora.ally).toBeNull();
  });

  it('no alliance without a season leader', () => {
    const { ctx, state, events } = makeCtx([0]);
    state.match = 3; // all nations have 0 wins -> no leader
    diplomacyTick(ctx);
    expect(types(events)).not.toContain('allianceFormed');
  });

  it('no alliance in match 1', () => {
    const { ctx, aurora, events } = makeCtx([0]);
    aurora.wins = 2;
    diplomacyTick(ctx);
    expect(types(events)).not.toContain('allianceFormed');
  });

  it('betrayal breaks the alliance, sets focus 4 and the next attacks get the bonus', () => {
    // dice: betrayal chance (0 = happens), then pick of the betrayer (0 = first allied nation)
    const { ctx, state, ember, nyx, events } = makeCtx([0, 0]);
    ember.ally = 'nyx';
    nyx.ally = 'ember';
    diplomacyTick(ctx);
    expect(types(events)).toContain('betrayal');
    expect(ember.ally).toBeNull();
    expect(nyx.ally).toBeNull();
    expect(ember.focus).toBe('nyx');
    expect(ember.focusN).toBe(4);

    ctx.rng = makeCtx(null, 3).ctx.rng; // real dice for the attack itself
    launchAttack(ctx, ember);
    expect(state.packets[0]?.defender).toBe('nyx');
    expect(state.packets[0]?.betrayal).toBe(true);
    expect(ember.focusN).toBe(3);
  });

  it('allies stay allied when the betrayal roll fails', () => {
    const { ctx, ember, nyx } = makeCtx([0.5]);
    ember.ally = 'nyx';
    nyx.ally = 'ember';
    diplomacyTick(ctx);
    expect(ember.ally).toBe('nyx');
  });
});
