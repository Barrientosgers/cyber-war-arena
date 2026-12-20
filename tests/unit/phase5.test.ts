import { describe, expect, it } from 'vitest';
import { notesFor } from '../../src/audio/sound';
import { commentary } from '../../src/narration/templates';
import { Engine } from '../../src/sim/engine';
import type { SimEvent } from '../../src/sim/events';
import {
  SAVE_KEY,
  cleanPrefs,
  clearGame,
  isGameState,
  loadGame,
  loadPrefs,
  saveGame,
} from '../../src/storage/save';
import { scripted } from './helpers';

/** A tiny in-memory stand-in for localStorage. */
function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

function eventsOfOneMatch(seed: number): SimEvent[] {
  const engine = new Engine({ seed });
  const events: SimEvent[] = [];
  engine.bus.onAny((e) => events.push(e));
  engine.begin();
  engine.runMatch(2000);
  return events;
}

describe('narration variety', () => {
  const events = eventsOfOneMatch(6);
  const textsFor = (event: SimEvent): Set<string> => {
    const texts = new Set<string>();
    // Different dice values pick different phrasings; 0.001 also passes every chance roll.
    for (const roll of [0.001, 0.4, 0.7, 0.999]) {
      const ctx = { rng: scripted([], roll), allyOf: () => null };
      for (const line of commentary(event, ctx)) texts.add(`${line.who}:${line.text}`);
    }
    return texts;
  };

  it('the match-end, alliance, betrayal, new-version and season lines have 3+ phrasings', () => {
    const samples: SimEvent[] = [
      events.find((e) => e.type === 'matchWon') as SimEvent,
      { ...(events[0] as SimEvent), type: 'allianceFormed', a: 'aurora', b: 'ember' } as SimEvent,
      {
        ...(events[0] as SimEvent),
        type: 'betrayal',
        betrayer: 'nyx',
        victim: 'ember',
      } as SimEvent,
      {
        ...(events[0] as SimEvent),
        type: 'newVersion',
        attacker: 'nyx',
        tech: 'phish',
        version: 2,
      } as SimEvent,
      {
        ...(events[0] as SimEvent),
        type: 'seasonWon',
        champion: 'nyx',
        wins: 4,
        doctrine: 'stealth',
      } as SimEvent,
    ];
    for (const event of samples) {
      const byWho = new Map<string, number>();
      for (const text of textsFor(event)) {
        const who = text.split(':')[0] as string;
        byWho.set(who, (byWho.get(who) ?? 0) + 1);
      }
      // 4 dice values can show at most 4 phrasings per speaker; we need at least 3 of them.
      for (const count of byWho.values()) expect(count, event.type).toBeGreaterThanOrEqual(3);
    }
  });

  it('a wrong prediction gets a reaction too', () => {
    const base = events[0] as SimEvent;
    const wrong = {
      ...base,
      type: 'predictionResolved',
      pick: 'aurora',
      winner: 'nyx',
      correct: false,
      streak: 0,
    } as SimEvent;
    const lines = commentary(wrong, { rng: scripted([], 0.1), allyOf: () => null });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).toMatch(/Nyx/);
  });
});

describe('sound mapping', () => {
  const events = eventsOfOneMatch(6);

  it('breaches, blocks, detections and honeypots each make a sound; quiet events do not', () => {
    const typed = (type: string): SimEvent => events.find((e) => e.type === type) as SimEvent;
    for (const type of ['breach', 'blocked', 'detected', 'matchWon']) {
      expect(notesFor(typed(type)).length, type).toBeGreaterThan(0);
    }
    expect(notesFor(typed('thought'))).toEqual([]);
    expect(notesFor(typed('attackLaunched'))).toEqual([]);
  });

  it('the match win is a four-note rising fanfare', () => {
    const won = events.find((e) => e.type === 'matchWon') as SimEvent;
    const freqs = notesFor(won).map((n) => n.freq);
    expect(freqs).toEqual([523, 659, 784, 1047]);
  });

  it('a domain controller breach is deeper than an ordinary one', () => {
    const base = events.find((e) => e.type === 'breach') as SimEvent & { type: 'breach' };
    const normal = notesFor({ ...base, tech: 'phish', target: 'mail' });
    const deep = notesFor({ ...base, tech: 'pth', target: 'dc' });
    expect(deep[0]?.freq).toBeLessThan(normal[0]?.freq as number);
  });
});

describe('save and load', () => {
  it('a saved game restores and continues exactly like one that was never saved', () => {
    const original = new Engine({ seed: 21 });
    original.begin();
    original.runUntil(() => original.state.match >= 2, 2000);
    original.runUntil(() => original.state.clock > 5, 100);

    const storage = fakeStorage();
    expect(saveGame(original.state, { speed: 4, sound: true, volume: 0.5 }, storage)).toBe(true);
    const loaded = loadGame(storage);
    expect(loaded?.prefs).toEqual({ speed: 4, sound: true, volume: 0.5 });

    const restored = new Engine({ state: loaded?.state });
    original.runUntil(() => false, 60);
    restored.runUntil(() => false, 60);
    expect(restored.serialize()).toBe(original.serialize());
  });

  it('ignores missing, corrupt, outdated and wrong-shaped saves', () => {
    expect(loadGame(fakeStorage())).toBeNull();
    expect(loadGame(fakeStorage({ [SAVE_KEY]: 'not json {' }))).toBeNull();
    expect(
      loadGame(fakeStorage({ [SAVE_KEY]: JSON.stringify({ version: 99, game: {} }) })),
    ).toBeNull();
    expect(
      loadGame(fakeStorage({ [SAVE_KEY]: JSON.stringify({ version: 1, game: { season: 1 } }) })),
    ).toBeNull();
    expect(loadGame(null)).toBeNull();
  });

  it('rejects a state with a nation missing or a bad phase', () => {
    const state = JSON.parse(JSON.stringify(new Engine({ seed: 3 }).state));
    expect(isGameState(state)).toBe(true);
    expect(isGameState({ ...state, nations: state.nations.slice(0, 2) })).toBe(false);
    expect(isGameState({ ...state, phase: 'exploding' })).toBe(false);
    expect(isGameState({ ...state, season: 'one' })).toBe(false);
    expect(isGameState(null)).toBe(false);
  });

  it('cleans preferences and survives blocked storage', () => {
    expect(cleanPrefs({ speed: 3, sound: 'yes', volume: 7 })).toEqual({
      speed: 1,
      sound: false,
      volume: 1,
    });
    expect(cleanPrefs(undefined).speed).toBe(1);
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(
      saveGame(new Engine({ seed: 1 }).state, { speed: 1, sound: false, volume: 1 }, blocked),
    ).toBe(false);
    expect(loadGame(blocked)).toBeNull();
    expect(loadPrefs(blocked).speed).toBe(1);
    expect(() => clearGame(blocked)).not.toThrow();
  });

  it('clearGame removes the save', () => {
    const storage = fakeStorage();
    saveGame(new Engine({ seed: 1 }).state, { speed: 1, sound: false, volume: 1 }, storage);
    expect(loadGame(storage)).not.toBeNull();
    clearGame(storage);
    expect(loadGame(storage)).toBeNull();
  });
});

describe('skipping the replay and the champion screen', () => {
  it('skipIntermission goes straight to the next match', () => {
    const engine = new Engine({ seed: 6 });
    engine.begin();
    expect(engine.runMatch(2000)).toBe(true);
    expect(engine.state.phase).toBe('intermission');
    const match = engine.state.match;
    engine.skipIntermission();
    expect(engine.state.phase).toBe('playing');
    expect(engine.state.match).toBe(match + 1);
    engine.skipIntermission(); // harmless when not in an intermission
    expect(engine.state.match).toBe(match + 1);
  });

  it('skipChampion leaves the champion phase and starts the new season', () => {
    const engine = new Engine({ seed: 6 });
    engine.begin();
    for (let i = 0; i < 7; i++) {
      engine.runMatch(2000);
      if (i < 6) engine.skipIntermission();
    }
    engine.skipIntermission(); // season ends here: the champion screen follows
    expect(engine.state.phase).toBe('champion');
    expect(engine.state.champions).toHaveLength(1);
    engine.skipChampion();
    expect(engine.state.phase).toBe('playing');
    expect(engine.state.season).toBe(2);
  });
});
