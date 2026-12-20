// Season highlights: the last 8 big moments, labeled "S<season> M<match> · ...".

import { highlight } from '../narration/templates';
import type { Engine } from '../sim/engine';
import { esc } from './dom';

const MAX_ITEMS = 8;
const EMPTY = '<p class="ts muted0">Big moments will land here.</p>';

export class Highlights {
  private items: { text: string; color: string }[] = [];

  constructor(
    private readonly root: HTMLElement,
    engine: Engine,
  ) {
    engine.bus.onAny((event) => {
      const item = highlight(event);
      if (!item) return;
      this.items = [
        { text: `S${event.season} M${event.match} · ${item.text}`, color: item.color },
        ...this.items,
      ].slice(0, MAX_ITEMS);
      this.render();
    });
    this.render();
  }

  reset(): void {
    this.items = [];
    this.render();
  }

  private render(): void {
    this.root.innerHTML = this.items.length
      ? this.items
          .map(
            (h) =>
              `<div class="hl"><span class="dot" style="background:${h.color}" aria-hidden="true"></span><span>${esc(h.text)}</span></div>`,
          )
          .join('')
      : EMPTY;
  }
}
