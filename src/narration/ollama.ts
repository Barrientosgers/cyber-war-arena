// Optional local LLM narrator (Phase 9). Off by default and only offered when the page is served
// from this computer (localhost), so it never runs for visitors on GitHub Pages.
//
// The model only WRITES TEXT: a short doctrine speech for each nation at match start, and a
// two-sentence recap after a match. It never touches game decisions or the simulation's random
// numbers. Every request times out after 4 seconds, and any failure simply means "keep the
// template text that is already on screen".

import { DOCTRINES } from '../sim/data/doctrines';
import { TECHNIQUES } from '../sim/data/techniques';
import { nationDef } from '../sim/config';
import type { EventOf, SimEvent } from '../sim/events';
import type { DoctrineKey, NationId } from '../sim/types';

export const OLLAMA_URL = 'http://localhost:11434';
export const OLLAMA_MODEL = 'llama3.2:3b';
export const OLLAMA_TIMEOUT_MS = 4000;
export const SPEECH_MAX_CHARS = 200;
export const RECAP_MAX_CHARS = 320;
/** Loading a model from disk can take a while; this is the only request allowed to be slower. */
export const WARMUP_TIMEOUT_MS = 40_000;

type Fetcher = typeof fetch;

/** Is this page served from the viewer's own computer? Only then is the feature offered. */
export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/** Clean model output into safe, short, plain text. (It is also escaped when displayed.) */
export function sanitize(raw: unknown, maxChars: number, maxSentences = 3): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[`*_#>[\]{}\\|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Models like to wrap the answer in quotes. Double quotes are removed everywhere (they would
  // confuse the sentence splitter); apostrophes stay ("don't").
  text = text
    .replace(/["“”]/g, '')
    .replace(/^['‘’]+|['‘’]+$/g, '')
    .trim();
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [];
  text = sentences.slice(0, maxSentences).join('').trim();
  if (text.length > maxChars) {
    const cut = text.slice(0, maxChars);
    const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    text = lastStop > maxChars * 0.5 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}...`;
  }
  return text;
}

export function speechPrompt(nation: NationId, doctrine: DoctrineKey): string {
  const n = nationDef(nation);
  const d = DOCTRINES[doctrine];
  return (
    `You are the AI commander of the nation ${n.name} in a simulated cyber war game. ` +
    `For this match you chose the doctrine "${d.name}" (${d.motto}). ` +
    `Write ONE short, confident sentence (under 25 words) announcing your plan to your team. ` +
    `Plain text only, no quotes, no hashtags, no emoji.`
  );
}

export function recapPrompt(event: EventOf<'matchWon'>): string {
  const winner = nationDef(event.winner).name;
  const loser = nationDef(event.loser).name;
  const chain = event.steps.map((s) => TECHNIQUES[s.tech].name).join(', then ');
  const how = event.how === 'exfil' ? 'stole the crown jewels' : 'locked the vault with ransomware';
  return (
    `You are a sports-style commentator for a simulated cyber war game. ${winner} beat ${loser}: ` +
    `it ${how} using ${chain}. Doctrine: ${DOCTRINES[event.doctrine].name}. ` +
    `Write exactly TWO short sentences (each under 20 words) recapping the match for a viewer learning about security. ` +
    `Plain text only, no quotes, no lists, no emoji.`
  );
}

interface GenerateResponse {
  response?: unknown;
}

/** Ask Ollama for text. Resolves to the raw text, or null on any failure or after 4 seconds. */
export async function generate(
  prompt: string,
  fetcher: Fetcher = fetch,
  timeoutMs = OLLAMA_TIMEOUT_MS,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        keep_alive: '10m',
        options: { temperature: 0.8, num_predict: 90 },
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as GenerateResponse;
    return typeof data.response === 'string' ? data.response : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Ask Ollama to load the model into memory (no text is requested). Failures are ignored. */
export async function warmUp(
  fetcher: Fetcher = fetch,
  timeoutMs = WARMUP_TIMEOUT_MS,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetcher(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: OLLAMA_MODEL, keep_alive: '10m' }),
      signal: controller.signal,
    });
  } catch {
    // Nothing to do: the narrator just stays quiet if Ollama is not there.
  } finally {
    clearTimeout(timer);
  }
}

/** Is Ollama answering, and is the model installed? Resolves to an error message, or null. */
export async function checkOllama(
  fetcher: Fetcher = fetch,
  timeoutMs = OLLAMA_TIMEOUT_MS,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${OLLAMA_URL}/api/tags`, { signal: controller.signal });
    if (!response.ok)
      return 'Ollama answered with an error. The game keeps using its built-in text.';
    const data = (await response.json()) as { models?: { name?: unknown }[] };
    const names = (data.models ?? []).map((m) => (typeof m.name === 'string' ? m.name : ''));
    if (!names.includes(OLLAMA_MODEL)) {
      return `Ollama is running but the model is missing. Run: ollama pull ${OLLAMA_MODEL}`;
    }
    return null;
  } catch {
    return 'Could not reach Ollama at localhost:11434 (see the README for OLLAMA_ORIGINS). The game keeps using its built-in text.';
  } finally {
    clearTimeout(timer);
  }
}

/** Where the narrator puts the text it gets back. */
export interface NarratorSink {
  /** A nation's doctrine speech (shown in the command channel). */
  speech(nation: NationId, text: string): void;
  /** The two-sentence recap (shown by Rex). */
  recap(text: string): void;
}

/** Listens to the event stream and asks the model for text; never blocks or changes the game. */
export class OllamaNarrator {
  private active = false;
  private current = '';
  private busy = false;
  private readonly queue: (() => Promise<void>)[] = [];

  constructor(
    private readonly sink: NarratorSink,
    private readonly fetcher: Fetcher = fetch,
  ) {}

  get enabled(): boolean {
    return this.active;
  }

  /** Turn the narrator on or off. Turning it on quietly loads the model in the background. */
  set enabled(on: boolean) {
    if (on && !this.active) void warmUp(this.fetcher);
    this.active = on;
    if (!on) this.queue.length = 0;
  }

  /** Call for every simulation event. */
  handle(e: SimEvent): void {
    if (!this.enabled) return;
    const stamp = `${e.season}:${e.match}`;
    if (e.type === 'matchStarted') {
      this.current = stamp;
      this.queue.length = 0;
    } else if (e.type === 'doctrineChosen') {
      this.enqueue(stamp, speechPrompt(e.nation, e.doctrine), SPEECH_MAX_CHARS, 1, (text) =>
        this.sink.speech(e.nation, text),
      );
    } else if (e.type === 'matchWon') {
      this.enqueue(stamp, recapPrompt(e), RECAP_MAX_CHARS, 2, (text) => this.sink.recap(text));
    }
  }

  private enqueue(
    stamp: string,
    prompt: string,
    maxChars: number,
    maxSentences: number,
    deliver: (text: string) => void,
  ): void {
    this.queue.push(async () => {
      const raw = await generate(prompt, this.fetcher);
      const text = sanitize(raw, maxChars, maxSentences);
      // Drop text that arrives after the next match has started (it would be out of date).
      if (this.enabled && text && this.current === stamp) deliver(text);
    });
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let job = this.queue.shift(); job; job = this.queue.shift()) await job();
    } finally {
      this.busy = false;
    }
  }
}
