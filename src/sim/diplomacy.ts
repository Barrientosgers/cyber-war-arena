// Alliances and betrayal (B6.10). Checked once per sim second.

import { getNation, leader } from './nation';
import { chance, pick } from './rng';
import type { Nation, SimContext } from './types';

export function diplomacyTick(ctx: SimContext): void {
  const { state, rng, cfg, bus } = ctx;
  const D = cfg.diplomacy;
  const allied = state.nations.find((n) => n.ally !== null);
  const top = leader(state);

  if (!allied) {
    // No alliance yet: the two trailing nations may team up against the season leader.
    if (top && state.match >= D.allianceMinMatch && chance(rng, D.allianceChance)) {
      const [a, b] = state.nations.filter((n) => n.id !== top.id) as [Nation, Nation];
      a.ally = b.id;
      b.ally = a.id;
      bus.emit('allianceFormed', { a: a.id, b: b.id, leader: top.id });
      bus.emit('thought', {
        nation: a.id,
        thought: { kind: 'proposeAlliance', leader: top.id, partner: b.id },
      });
      bus.emit('thought', { nation: b.id, thought: { kind: 'acceptAlliance' } });
    }
  } else if (chance(rng, D.betrayalChance)) {
    // One ally turns on the other and attacks it with everything it learned.
    const betrayer = pick(
      rng,
      state.nations.filter((n) => n.ally !== null),
    );
    const victim = getNation(state, betrayer.ally as Nation['id']);
    betrayer.ally = null;
    victim.ally = null;
    betrayer.focus = victim.id;
    betrayer.focusN = D.betrayalAttacks;
    bus.emit('betrayal', { betrayer: betrayer.id, victim: victim.id });
    bus.emit('thought', { nation: betrayer.id, thought: { kind: 'betray', victim: victim.id } });
    bus.emit('thought', {
      nation: victim.id,
      thought: { kind: 'betrayed', betrayer: betrayer.id },
    });
  }
}
