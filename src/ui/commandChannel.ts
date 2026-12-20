// The command channel: the last 6 things the AI nations "thought", colored by nation.

import { commandLine } from '../narration/templates';
import { nationDef } from '../sim/config';
import type { Engine } from '../sim/engine';
import { esc } from './dom';

const MAX_LINES = 6;

export class CommandChannel {
  private lines: { color: string; name: string; text: string }[] = [];

  constructor(
    private readonly root: HTMLElement,
    engine: Engine,
  ) {
    engine.bus.onAny((event) => {
      const line = commandLine(event);
      if (!line) return;
      const def = nationDef(line.nation);
      this.lines = [{ color: def.color, name: def.name, text: line.text }, ...this.lines].slice(
        0,
        MAX_LINES,
      );
      this.render();
    });
    this.render();
  }

  reset(): void {
    this.lines = [];
    this.render();
  }

  private render(): void {
    this.root.innerHTML = this.lines
      .map(
        (l) =>
          `<div class="cmd"><span class="dot" style="background:${l.color}" aria-hidden="true"></span><p><b style="color:${l.color}">${esc(l.name)}:</b> “${esc(l.text)}”</p></div>`,
      )
      .join('');
  }
}
