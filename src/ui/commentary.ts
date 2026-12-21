// The broadcast desk: Rex and Dr. Lin's commentary (last 3 lines) and the lower-third caption
// under the stage. Both are produced from simulation events by the narration templates.

import { caption, commentary } from '../narration/templates';
import type { NarrationContext } from '../narration/templates';
import type { CastLine } from '../narration/templates';
import type { Engine } from '../sim/engine';
import type { Random } from '../sim/rng';
import { esc } from './dom';

const MAX_LINES = 3;
/** Screen readers hear at most one caption every 3 seconds (B10.4). */
const ANNOUNCE_EVERY_MS = 3000;

const SPEAKERS = {
  rex: { badge: 'RX', label: 'Rex · play-by-play', style: 'background:#FAEEDA;color:#633806' },
  lin: {
    badge: 'DL',
    label: 'Dr. Lin · security analyst',
    style: 'background:#EEEDFE;color:#3C3489',
  },
} as const;

const IDLE_TEXT = 'Three nations are scanning the internet for a way in...';

export class Commentary {
  private lines: CastLine[] = [];
  private lastAnnounce = 0;
  /** Show MITRE IDs in captions (Settings). */
  showMitre = true;
  private announceTimer: number | undefined;

  constructor(
    private readonly castRoot: HTMLElement,
    private readonly lowerRoot: HTMLElement,
    private readonly liveRegion: HTMLElement,
    engine: Engine,
    rng: Random,
  ) {
    const context: NarrationContext = {
      rng,
      allyOf: (id) => engine.state.nations.find((n) => n.id === id)?.ally ?? null,
    };
    engine.bus.onAny((event) => {
      const spoken = commentary(event, context);
      if (spoken.length > 0) {
        this.lines = [...spoken.reverse(), ...this.lines].slice(0, MAX_LINES);
        this.renderLines();
      }
      const cap = caption(event, this.showMitre);
      if (cap) this.showCaption(cap.tag, cap.color, cap.text);
    });
    this.reset();
  }

  /** Add one line of commentary from outside the event stream (the optional local AI narrator). */
  say(line: CastLine): void {
    this.lines = [line, ...this.lines].slice(0, MAX_LINES);
    this.renderLines();
  }

  reset(): void {
    this.lines = [];
    this.renderLines();
    this.showCaption('Live', '#3A4654', IDLE_TEXT, '#E8EDF2', false);
  }

  private renderLines(): void {
    this.castRoot.innerHTML = this.lines
      .map((line) => {
        const who = SPEAKERS[line.who];
        return `<div class="cast"><div class="av" style="${who.style}" aria-hidden="true">${who.badge}</div><div><p class="who">${who.label}</p><p>${esc(line.text)}</p></div></div>`;
      })
      .join('');
  }

  private showCaption(
    tag: string,
    color: string,
    text: string,
    tagInk = '#070B10',
    announce = true,
  ): void {
    this.lowerRoot.innerHTML = `<span class="tag" style="background:${color};color:${tagInk}">${esc(tag)}</span><span class="cap-text">${esc(text)}</span>`;
    if (announce) this.announce(`${tag}. ${text}`);
  }

  /** Update the hidden live region, no more often than every 3 seconds (latest text wins). */
  private announce(text: string): void {
    const wait = this.lastAnnounce + ANNOUNCE_EVERY_MS - Date.now();
    window.clearTimeout(this.announceTimer);
    if (wait <= 0) {
      this.lastAnnounce = Date.now();
      this.liveRegion.textContent = text;
    } else {
      this.announceTimer = window.setTimeout(() => {
        this.lastAnnounce = Date.now();
        this.liveRegion.textContent = text;
      }, wait);
    }
  }
}
