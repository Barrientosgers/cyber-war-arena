import { describe, expect, it } from 'vitest';
import { caption, commandLine, commentary, highlight } from '../../src/narration/templates';
import { Engine } from '../../src/sim/engine';
import type { SimEvent } from '../../src/sim/events';
import { scripted } from './helpers';

function eventsOfOneMatch(seed: number): SimEvent[] {
  const engine = new Engine({ seed });
  const events: SimEvent[] = [];
  engine.bus.onAny((e) => events.push(e));
  engine.begin();
  engine.runMatch(2000);
  return events;
}

describe('narration templates', () => {
  const events = eventsOfOneMatch(6);
  const ctx = { rng: scripted([0], 0), allyOf: () => null };

  it('every thought and doctrine event has command channel text', () => {
    const lines = events.filter((e) => e.type === 'thought' || e.type === 'doctrineChosen');
    expect(lines.length).toBeGreaterThan(5);
    for (const e of lines) {
      const line = commandLine(e);
      expect(line?.text.length).toBeGreaterThan(10);
    }
  });

  it('matchWon produces commentary from both commentators, a caption and a highlight', () => {
    const won = events.find((e) => e.type === 'matchWon') as SimEvent;
    const lines = commentary(won, ctx);
    expect(lines.map((l) => l.who)).toEqual(['rex', 'lin']);
    expect(caption(won)?.tag).toBe('Match over');
    expect(highlight(won)?.text).toMatch(/crown jewels/);
  });

  it('the first match starts with a welcome from Rex and Dr. Lin', () => {
    const start = events.find((e) => e.type === 'matchStarted') as SimEvent;
    expect(commentary(start, ctx).map((l) => l.who)).toEqual(['rex', 'lin']);
  });

  it('commentary never uses the sim dice, and a "no" roll silences chancy lines', () => {
    const quiet = { rng: scripted([], 0.999), allyOf: () => null };
    const plainBreaches = events.filter(
      (e) => e.type === 'breach' && e.target !== 'dc' && e.target !== 'db' && e.tech !== 'zeroday',
    );
    for (const e of plainBreaches) expect(commentary(e, quiet)).toEqual([]);
  });

  it('every breach has a caption with the MITRE ID', () => {
    for (const e of events.filter((x) => x.type === 'breach')) {
      expect(caption(e)?.text).toMatch(/MITRE T\d{4}/);
    }
  });
});
