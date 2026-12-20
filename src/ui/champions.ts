// Hall of champions: one line per finished season.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import type { Engine } from '../sim/engine';
import { esc } from './dom';

const EMPTY = '<p class="ts muted0">The first season champion is crowned after match 7.</p>';

export class Champions {
  constructor(
    private readonly root: HTMLElement,
    private readonly engine: Engine,
  ) {
    engine.bus.on('seasonWon', () => this.render());
    this.render();
  }

  /** Redraw from the engine state (also used after a reset). */
  render(): void {
    const champions = this.engine.state.champions;
    this.root.innerHTML = champions.length
      ? champions
          .map((c) => {
            const def = nationDef(c.nation);
            return `<div class="hl"><span class="dot" style="background:${def.color}" aria-hidden="true"></span><span><b>Season ${c.season}:</b> ${esc(def.name)} · ${c.wins} wins · doctrine ${esc(DOCTRINES[c.doctrine].name)}</span></div>`;
          })
          .join('')
      : EMPTY;
  }
}
