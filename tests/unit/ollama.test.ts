import { describe, expect, it } from 'vitest';
import {
  OllamaNarrator,
  checkOllama,
  generate,
  isLocalHost,
  recapPrompt,
  warmUp,
  sanitize,
  speechPrompt,
} from '../../src/narration/ollama';
import type { SimEvent } from '../../src/sim/events';

type Fetcher = typeof fetch;

function reply(body: unknown, ok = true): Fetcher {
  return (async () => ({ ok, json: async () => body }) as Response) as Fetcher;
}

const started = (match: number): SimEvent =>
  ({ type: 'matchStarted', season: 1, match, time: 0 }) as SimEvent;
const doctrine = (match: number): SimEvent => ({
  type: 'doctrineChosen',
  season: 1,
  match,
  time: 0,
  nation: 'aurora',
  doctrine: 'hunter',
});
const won: SimEvent = {
  type: 'matchWon',
  season: 1,
  match: 1,
  time: 30,
  winner: 'nyx',
  loser: 'aurora',
  how: 'exfil',
  doctrine: 'stealth',
  steps: [{ node: 'web', tech: 'exploit' }],
} as SimEvent;

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

describe('isLocalHost', () => {
  it('accepts only this computer', () => {
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('barrientosgers.github.io')).toBe(false);
    expect(isLocalHost('evil-localhost.com')).toBe(false);
  });
});

describe('sanitize', () => {
  it('returns empty text for anything that is not a string', () => {
    expect(sanitize(null, 100)).toBe('');
    expect(sanitize({ a: 1 }, 100)).toBe('');
  });

  it('strips tags, markdown and control characters, and unwraps quotes', () => {
    const dirty = '"<script>alert(1)</script>We **strike** at `dawn`.\u0000\n\nNext line"';
    const clean = sanitize(dirty, 200);
    expect(clean).not.toMatch(/[<>*`\n]/);
    expect(clean.includes(String.fromCharCode(0))).toBe(false);
    expect(clean.startsWith('"')).toBe(false);
    expect(clean).toContain('We strike at dawn.');
  });

  it('keeps at most the requested number of sentences', () => {
    expect(sanitize('One. Two. Three. Four.', 200, 2)).toBe('One. Two.');
  });

  it('caps the length, preferring a sentence end', () => {
    const long = `${'Short sentence. '.repeat(30)}`;
    const clean = sanitize(long, 60, 99);
    expect(clean.length).toBeLessThanOrEqual(63);
    expect(clean.endsWith('.')).toBe(true);
    expect(sanitize('x'.repeat(500), 40).length).toBeLessThanOrEqual(43);
  });
});

describe('prompts', () => {
  it('mention the nation and doctrine, and ask for plain text', () => {
    const p = speechPrompt('ember', 'blitz');
    expect(p).toContain('Ember');
    expect(p).toContain('Blitz');
    expect(p).toMatch(/plain text/i);
  });

  it('recap prompt names both nations and the techniques used', () => {
    const p = recapPrompt(won as Extract<SimEvent, { type: 'matchWon' }>);
    expect(p).toContain('Nyx');
    expect(p).toContain('Aurora');
    expect(p).toMatch(/TWO short sentences/);
  });
});

describe('generate and checkOllama', () => {
  it('returns the response text', async () => {
    expect(await generate('hi', reply({ response: 'Hello there.' }))).toBe('Hello there.');
  });

  it('returns null on HTTP errors, bad data and network failures', async () => {
    expect(await generate('hi', reply({}, false))).toBeNull();
    expect(await generate('hi', reply({ response: 42 }))).toBeNull();
    const broken = (async () => {
      throw new Error('offline');
    }) as Fetcher;
    expect(await generate('hi', broken)).toBeNull();
  });

  it('gives up after the timeout', async () => {
    const hang = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as unknown as Fetcher;
    const started = Date.now();
    expect(await generate('hi', hang, 50)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('checkOllama explains each failure and passes when the model is installed', async () => {
    expect(await checkOllama(reply({ models: [{ name: 'llama3.2:3b' }] }))).toBeNull();
    expect(await checkOllama(reply({ models: [{ name: 'other' }] }))).toMatch(/ollama pull/);
    expect(await checkOllama(reply({}, false))).toMatch(/error/);
    const offline = (async () => {
      throw new Error('offline');
    }) as Fetcher;
    expect(await checkOllama(offline)).toMatch(/OLLAMA_ORIGINS/);
  });
});

describe('warmUp', () => {
  it('never throws, even when Ollama is not there', async () => {
    const offline = (async () => {
      throw new Error('offline');
    }) as Fetcher;
    await expect(warmUp(offline)).resolves.toBeUndefined();
  });
});

describe('OllamaNarrator', () => {
  function setup(fetcher: Fetcher) {
    const speeches: string[] = [];
    const recaps: string[] = [];
    const narrator = new OllamaNarrator(
      { speech: (_n, t) => speeches.push(t), recap: (t) => recaps.push(t) },
      fetcher,
    );
    return { narrator, speeches, recaps };
  }

  it('does nothing and makes no requests while off', async () => {
    let calls = 0;
    const { narrator, speeches } = setup((async () => {
      calls += 1;
      return { ok: true, json: async () => ({ response: 'Hi.' }) };
    }) as unknown as Fetcher);
    narrator.handle(started(1));
    narrator.handle(doctrine(1));
    await settle();
    expect(calls).toBe(0);
    expect(speeches).toEqual([]);
  });

  it('delivers a sanitized speech and recap when on', async () => {
    const { narrator, speeches, recaps } = setup(reply({ response: '"We strike first." Extra.' }));
    narrator.enabled = true;
    narrator.handle(started(1));
    narrator.handle(doctrine(1));
    narrator.handle(won);
    await settle();
    expect(speeches).toEqual(['We strike first.']);
    expect(recaps.length).toBe(1);
  });

  it('stays silent when the model fails', async () => {
    const { narrator, speeches, recaps } = setup(reply({}, false));
    narrator.enabled = true;
    narrator.handle(started(1));
    narrator.handle(doctrine(1));
    narrator.handle(won);
    await settle();
    expect(speeches).toEqual([]);
    expect(recaps).toEqual([]);
  });

  it('drops text that arrives after the next match started', async () => {
    const { narrator, speeches } = setup((async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { ok: true, json: async () => ({ response: 'Too late.' }) };
    }) as unknown as Fetcher);
    narrator.enabled = true;
    narrator.handle(started(1));
    narrator.handle(doctrine(1));
    narrator.handle(started(2));
    await new Promise((r) => setTimeout(r, 80));
    expect(speeches).toEqual([]);
  });
});
