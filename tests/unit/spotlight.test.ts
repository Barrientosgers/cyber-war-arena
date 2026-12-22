import { describe, expect, it } from 'vitest';
import { focusSpot, involvesNation } from '../../src/render/spotlight';
import { visibleLines } from '../../src/ui/commandChannel';
import { Engine } from '../../src/sim/engine';
import type { SimEvent } from '../../src/sim/events';
import type { NationId } from '../../src/sim/types';

const NATIONS: NationId[] = ['aurora', 'ember', 'nyx'];

/** Play one seeded match and collect every event. */
function playMatch(seed = 6): SimEvent[] {
  const engine = new Engine({ seed });
  const events: SimEvent[] = [];
  engine.bus.onAny((e) => events.push(e));
  engine.begin();
  for (let i = 0; i < 60 * 300 && !events.some((e) => e.type === 'matchWon'); i++) engine.step();
  return events;
}

describe('involvesNation', () => {
  const events = playMatch();

  it('matches attackers, defenders and winners, and never the viewer prediction', () => {
    const attack = events.find((e) => e.type === 'attackLaunched');
    if (attack?.type !== 'attackLaunched') throw new Error('no attack in the match');
    expect(involvesNation(attack, attack.attacker)).toBe(true);
    expect(involvesNation(attack, attack.defender)).toBe(true);
    const third = NATIONS.find((n) => n !== attack.attacker && n !== attack.defender) as NationId;
    expect(involvesNation(attack, third)).toBe(false);

    const prediction = {
      type: 'predictionResolved',
      season: 1,
      match: 1,
      time: 0,
      pick: 'aurora',
      winner: 'nyx',
      correct: false,
      streak: 0,
    } as SimEvent;
    expect(involvesNation(prediction, 'aurora')).toBe(false);
    expect(involvesNation(prediction, 'nyx')).toBe(true);
  });

  it('every attack or breach involves exactly two nations', () => {
    for (const e of events) {
      if (e.type !== 'attackLaunched' && e.type !== 'breach') continue;
      expect(NATIONS.filter((n) => involvesNation(e, n)).length).toBe(2);
    }
  });

  it('every machine-level event is followed by at least one nation', () => {
    for (const e of events) {
      if (focusSpot(e) === null) continue;
      expect(NATIONS.some((n) => involvesNation(e, n))).toBe(true);
    }
  });
});

describe('focusSpot', () => {
  it('points at the defender machine for attacks and at the right machine for defenses', () => {
    const events = playMatch();
    const breach = events.find((e) => e.type === 'breach');
    if (breach?.type !== 'breach') throw new Error('no breach in the match');
    expect(focusSpot(breach)).toEqual({ nation: breach.defender, node: breach.target });
    const hunt = events.find((e) => e.type === 'huntStarted');
    if (hunt?.type === 'huntStarted') {
      expect(focusSpot(hunt)).toEqual({ nation: hunt.nation, node: hunt.node });
    }
  });

  it('has no spot for events that are not about a machine', () => {
    const banner = { type: 'matchStarted', season: 1, match: 1, time: 0 } as SimEvent;
    expect(focusSpot(banner)).toBeNull();
  });
});

describe('visibleLines (command channel)', () => {
  const lines = [
    { nation: 'aurora', text: '1' },
    { nation: 'ember', text: '2' },
    { nation: 'aurora', text: '3' },
    { nation: 'nyx', text: '4' },
    { nation: 'aurora', text: '5' },
  ] as const;

  it('shows everyone when nobody is followed, capped at the maximum', () => {
    expect(visibleLines(lines, null, 3).map((l) => l.text)).toEqual(['1', '2', '3']);
  });

  it('shows only the followed nation, newest first', () => {
    expect(visibleLines(lines, 'aurora').map((l) => l.text)).toEqual(['1', '3', '5']);
    expect(visibleLines(lines, 'nyx').map((l) => l.text)).toEqual(['4']);
  });

  it('is empty when the followed nation has said nothing yet', () => {
    expect(visibleLines([{ nation: 'ember', text: 'x' }], 'nyx')).toEqual([]);
  });
});
