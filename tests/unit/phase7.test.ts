import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, cleanPrefs } from '../../src/storage/save';
import {
  STATS_KEY,
  applyEvent,
  clearStats,
  emptyStats,
  isStats,
  loadStats,
  rate,
  recordDoctrines,
  saveStats,
  summarize,
} from '../../src/storage/stats';
import { Engine } from '../../src/sim/engine';
import type { SimEvent } from '../../src/sim/events';
import { TECHNIQUES } from '../../src/sim/data/techniques';
import { MAX_SEED, parseSeed } from '../../src/ui/settings';
import { viewFromHash } from '../../src/ui/views';
import {
  MatchRecorder,
  lessonsFor,
  reportFileName,
  reportToHtml,
  reportToMarkdown,
  type MatchReport,
} from '../../src/ui/report';
import { caption } from '../../src/narration/templates';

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

/** Play `matches` full matches and return the events and the recorder. */
function play(seed: number, matches: number) {
  const engine = new Engine({ seed });
  const recorder = new MatchRecorder(engine);
  const events: SimEvent[] = [];
  engine.bus.onAny((e) => events.push(e));
  engine.begin();
  for (let i = 0; i < matches; i++) {
    engine.runMatch(2000);
    engine.skipIntermission();
  }
  return { engine, recorder, events };
}

describe('after-action reports', () => {
  const { recorder, events } = play(6, 3);

  it('makes one report per finished match, newest first', () => {
    expect(recorder.reports).toHaveLength(3);
    expect(recorder.reports.map((r) => r.match)).toEqual([3, 2, 1]);
    expect(new Set(recorder.reports.map((r) => r.id)).size).toBe(3);
    expect(recorder.get(recorder.reports[0]?.id as number)).toBe(recorder.reports[0]);
  });

  it('matches what the simulation reported', () => {
    const won = events.filter((e) => e.type === 'matchWon');
    const first = recorder.reports[2] as MatchReport;
    const e = won[0] as Extract<SimEvent, { type: 'matchWon' }>;
    expect(first.winner).toBe(e.winner);
    expect(first.loser).toBe(e.loser);
    expect(first.how).toBe(e.how);
    expect(first.steps).toEqual(e.steps);
    expect(first.duration).toBeCloseTo(e.time);
    expect(first.doctrines[e.winner]).toBe(e.doctrine);
  });

  it('counts every attack of the match in the technique table', () => {
    const first = recorder.reports[2] as MatchReport;
    const resolved = events.filter(
      (e) => e.type === 'attackResolved' && e.match === 1 && e.season === 1,
    );
    const attempts = first.techniques.reduce((sum, row) => sum + row.attempts, 0);
    expect(attempts).toBe(resolved.length);
    for (const row of first.techniques) {
      expect(row.successes).toBeLessThanOrEqual(row.attempts);
      expect(row.detections).toBeLessThanOrEqual(row.attempts);
    }
    const sorted = [...first.techniques].sort((a, b) => b.attempts - a.attempts);
    expect(first.techniques.map((r) => r.attempts)).toEqual(sorted.map((r) => r.attempts));
  });

  it('gives two or three lessons that quote the techniques that mattered', () => {
    for (const report of recorder.reports) {
      expect(report.lessons.length).toBeGreaterThanOrEqual(1);
      expect(report.lessons.length).toBeLessThanOrEqual(3);
    }
    const lessons = lessonsFor([
      { node: 'mail', tech: 'phish' },
      { node: 'mail', tech: 'phish' },
      { node: 'dc', tech: 'pth' },
      { node: 'db', tech: 'exfil' },
      { node: 'db', tech: 'ransom' },
    ]);
    expect(lessons).toHaveLength(3);
    expect(lessons[0]).toContain(TECHNIQUES.phish.det);
    expect(lessons[0]).toContain('T1566');
  });

  it("only lists the losing nation's defensive moves", () => {
    const engine = new Engine({ seed: 6 });
    const recorder = new MatchRecorder(engine);
    engine.begin();
    // The winner's honeypot must not appear in the loser's report.
    engine.bus.emit('honeypotDeployed', { nation: 'aurora' });
    engine.bus.emit('honeypotDeployed', { nation: 'aurora' });
    engine.bus.emit('segmented', { nation: 'ember' });
    engine.bus.emit('matchWon', {
      winner: 'aurora',
      loser: 'ember',
      how: 'exfil',
      doctrine: 'blitz',
      steps: [{ node: 'db', tech: 'exfil' }],
    });
    const report = recorder.reports[0] as MatchReport;
    const text = report.defense.map((m) => m.action).join(' | ');
    expect(text).toContain('Cut the file server');
    expect(text).not.toContain('honeypot');
  });

  it('a new match starts with fresh counters, and reset() forgets the reports', () => {
    const engine = new Engine({ seed: 6 });
    const recorder = new MatchRecorder(engine);
    engine.begin();
    engine.bus.emit('detected', {
      attacker: 'aurora',
      defender: 'ember',
      tech: 'phish',
      target: 'mail',
    });
    engine.bus.emit('matchStarted', {});
    engine.bus.emit('matchWon', {
      winner: 'aurora',
      loser: 'ember',
      how: 'ransom',
      doctrine: 'blitz',
      steps: [{ node: 'db', tech: 'ransom' }],
    });
    expect(recorder.reports[0]?.defense).toEqual([]);
    recorder.reset();
    expect(recorder.reports).toHaveLength(0);
  });

  it('notifies listeners when a report is ready', () => {
    const engine = new Engine({ seed: 6 });
    const recorder = new MatchRecorder(engine);
    const seen: number[] = [];
    recorder.onReport((r) => seen.push(r.match));
    engine.begin();
    engine.runMatch(2000);
    expect(seen).toEqual([1]);
  });

  it('exports Markdown with every section, MITRE IDs and a safe file name', () => {
    const report = recorder.reports[0] as MatchReport;
    const md = reportToMarkdown(report);
    for (const heading of [
      '# After-action report: Season 1, Match 3',
      '## Doctrines',
      '## Kill chain',
      '## Every technique used',
      'key defensive moves',
      '## Lessons for real defenders',
    ]) {
      expect(md).toContain(heading);
    }
    expect(md).toMatch(/MITRE T\d{4}/);
    expect(md).toContain('| Technique | MITRE |');
    expect(md).toContain('No real system was attacked');
    expect(reportFileName(report)).toBe('cyber-war-arena-report-s1-m3.md');
  });

  it('the HTML version hides MITRE IDs on request and escapes text', () => {
    const report = recorder.reports[0] as MatchReport;
    expect(reportToHtml(report, true)).toContain('class="mitre"');
    expect(reportToHtml(report, false)).not.toContain('class="mitre"');
    const evil = {
      ...report,
      defense: [{ action: '<img src=x onerror=1>', result: '&', worked: true }],
    };
    const html = reportToHtml(evil, true);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});

describe('MITRE toggle in captions', () => {
  it('breach captions show the ID only when asked', () => {
    const { events } = play(6, 1);
    const breach = events.find((e) => e.type === 'breach') as SimEvent;
    expect(caption(breach, true)?.text).toMatch(/MITRE T\d{4}/);
    expect(caption(breach, false)?.text).not.toMatch(/MITRE/);
  });
});

describe('statistics', () => {
  it('counts matches, length, win types, alliances, betrayals and seasons from events', () => {
    const { events } = play(6, 7);
    const stats = emptyStats();
    for (const e of events) applyEvent(stats, e);
    const won = events.filter((e) => e.type === 'matchWon') as Extract<
      SimEvent,
      { type: 'matchWon' }
    >[];
    expect(stats.matches).toBe(7);
    expect(stats.exfil + stats.ransom).toBe(7);
    expect(stats.seasons).toBe(1);
    expect(stats.seconds).toBeCloseTo(won.reduce((sum, e) => sum + e.time, 0));
    expect(summarize(stats).averageSeconds).toBeCloseTo(stats.seconds / 7);
    expect(stats.alliances).toBe(events.filter((e) => e.type === 'allianceFormed').length);
    const attempts = Object.values(stats.attacks)
      .flatMap((m) => Object.values(m))
      .reduce((s, c) => s + c.attempts, 0);
    expect(attempts).toBe(events.filter((e) => e.type === 'attackResolved').length);
  });

  it('counts doctrines once per finished match', () => {
    const stats = emptyStats();
    recordDoctrines(stats, { aurora: 'blitz', ember: 'blitz', nyx: 'hunter' }, 'nyx');
    expect(stats.doctrines.blitz).toEqual({ used: 2, won: 0 });
    expect(stats.doctrines.hunter).toEqual({ used: 1, won: 1 });
    const rates = summarize(stats).doctrineRates;
    expect(rates.find((r) => r.doctrine === 'hunter')?.rate).toBe(1);
    expect(rates.find((r) => r.doctrine === 'fortress')?.rate).toBeNull();
    expect(rate({ attempts: 0, successes: 0 })).toBeNull();
    expect(rate({ attempts: 4, successes: 1 })).toBe(0.25);
  });

  it('saves, loads, clears, and ignores corrupt or wrong-shaped data', () => {
    const storage = fakeStorage();
    const stats = emptyStats();
    stats.matches = 5;
    expect(saveStats(stats, storage)).toBe(true);
    expect(loadStats(storage).matches).toBe(5);
    clearStats(storage);
    expect(loadStats(storage).matches).toBe(0);
    expect(loadStats(fakeStorage({ [STATS_KEY]: '{oops' })).matches).toBe(0);
    expect(loadStats(fakeStorage({ [STATS_KEY]: JSON.stringify({ version: 1 }) })).matches).toBe(0);
    expect(loadStats(null).matches).toBe(0);
    const negative = { ...emptyStats(), matches: -3 };
    expect(isStats(negative)).toBe(false);
    expect(isStats(emptyStats())).toBe(true);
  });
});

describe('heatmap colors', () => {
  it('white text has at least 4.5:1 contrast on every cell strength', async () => {
    const { HEAT_RGB, heatAlpha } = await import('../../src/ui/stats');
    const channel = (v: number): number => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const lum = (rgb: readonly number[]): number =>
      0.2126 * channel(rgb[0] as number) +
      0.7152 * channel(rgb[1] as number) +
      0.0722 * channel(rgb[2] as number);
    const card = [15, 21, 28];
    for (let step = 0; step <= 20; step++) {
      const r = step / 20;
      const alpha = heatAlpha(r);
      expect(alpha).toBeLessThanOrEqual(1);
      const bg = HEAT_RGB.map((v, i) => alpha * v + (1 - alpha) * (card[i] as number));
      expect(1.05 / (lum(bg) + 0.05), `rate ${r.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('settings helpers', () => {
  it('parses seeds: whole numbers from 1 to 2^31-1 only', () => {
    expect(parseSeed('1234')).toBe(1234);
    expect(parseSeed('  42 ')).toBe(42);
    expect(parseSeed(String(MAX_SEED))).toBe(MAX_SEED);
    for (const bad of ['', '0', '-5', '1.5', 'abc', '12 34', String(MAX_SEED + 1), '99999999999']) {
      expect(parseSeed(bad), bad).toBeNull();
    }
  });

  it('keeps old saves working: missing new preferences fall back to defaults', () => {
    expect(cleanPrefs({ speed: 4, sound: true, volume: 0.5 })).toEqual({
      ...DEFAULT_PREFS,
      speed: 4,
      sound: true,
      volume: 0.5,
    });
    expect(cleanPrefs({ reducedEffects: true, showMitre: false })).toMatchObject({
      reducedEffects: true,
      showMitre: false,
    });
  });
});

describe('page routing', () => {
  it('maps the address hash to a page', () => {
    expect(viewFromHash('#learn')).toBe('learn');
    expect(viewFromHash('#stats')).toBe('stats');
    expect(viewFromHash('')).toBeNull();
    expect(viewFromHash('#')).toBeNull();
    expect(viewFromHash('#other')).toBeNull();
  });
});
