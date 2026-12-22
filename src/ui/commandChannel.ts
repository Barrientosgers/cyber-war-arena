// The command channel: the last 6 things the AI nations "thought", colored by nation.
// In spotlight mode it shows only the followed nation's thoughts.

import { commandLine } from '../narration/templates';
import { nationDef } from '../sim/config';
import type { Engine } from '../sim/engine';
import type { NationId } from '../sim/types';
import { esc } from './dom';

const MAX_LINES = 6;
/** Lines kept in memory so that switching who is followed can show recent history. */
const MEMORY = 60;

export interface ChannelLine {
  nation: NationId;
  text: string;
}

/** The lines to show, newest first: everyone's, or only the followed nation's. */
export function visibleLines(
  lines: readonly ChannelLine[],
  following: NationId | null,
  max = MAX_LINES,
): ChannelLine[] {
  const shown = following === null ? lines : lines.filter((l) => l.nation === following);
  return shown.slice(0, max);
}

export class CommandChannel {
  /** Newest first. */
  private lines: ChannelLine[] = [];
  private following: NationId | null = null;

  constructor(
    private readonly root: HTMLElement,
    engine: Engine,
  ) {
    engine.bus.onAny((event) => {
      const line = commandLine(event);
      if (!line) return;
      this.add(line.nation, line.text);
    });
    this.render();
  }

  /** Add one line (also used for the optional local AI narrator's doctrine speeches). */
  add(nation: NationId, text: string): void {
    this.lines = [{ nation, text }, ...this.lines].slice(0, MEMORY);
    this.render();
  }

  /** Spotlight mode: show only this nation's thoughts (null = everyone). */
  setFollowing(nation: NationId | null): void {
    this.following = nation;
    this.render();
  }

  reset(): void {
    this.lines = [];
    this.render();
  }

  private render(): void {
    const shown = visibleLines(this.lines, this.following);
    const note =
      this.following === null
        ? ''
        : `<p class="follow-note">Following ${esc(nationDef(this.following).name)}: only its thoughts are shown.</p>`;
    const empty =
      this.following !== null && shown.length === 0
        ? `<p class="follow-note">Waiting for ${esc(nationDef(this.following).name)} to think...</p>`
        : '';
    this.root.innerHTML =
      note +
      shown
        .map((l) => {
          const def = nationDef(l.nation);
          return `<div class="cmd"><span class="dot" style="background:${def.color}" aria-hidden="true"></span><p><b style="color:${def.color}">${esc(def.name)}:</b> “${esc(l.text)}”</p></div>`;
        })
        .join('') +
      empty;
  }
}
