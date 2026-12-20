// The season champion screen: a celebration over the stage while the engine is in its
// "champion" phase. It has a Continue button to skip the wait.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import type { Engine } from '../sim/engine';
import type { Champion, Phase } from '../sim/types';
import { esc } from './dom';

export class ChampionScreen {
  private readonly root: HTMLElement;
  private visible = false;

  constructor(stageBox: HTMLElement, engine: Engine, onContinue: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'champion-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'status');
    stageBox.append(this.root);
    this.root.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('button')) onContinue();
    });
    engine.bus.on('seasonWon', (e) => {
      const champion = engine.state.champions[0];
      if (champion) this.show(champion, e.season);
    });
  }

  /** Show the screen for a champion. */
  show(champion: Champion, season = champion.season): void {
    const def = nationDef(champion.nation);
    this.root.style.setProperty('--champion', def.color);
    this.root.innerHTML = `<div class="champion-card">
      <p class="champion-kicker">Season ${season} champions</p>
      <h2 style="color:${def.color}">${esc(def.name)}</h2>
      <p>${champion.wins} wins · doctrine ${esc(DOCTRINES[champion.doctrine].name)}</p>
      <p class="champion-note">Everything they learned carries into the next season.</p>
      <button type="button" class="go">Continue</button>
    </div>`;
    this.root.hidden = false;
    this.visible = true;
  }

  /** Called every frame: hide the screen once the engine leaves the champion phase. */
  sync(phase: Phase): void {
    if (this.visible && phase !== 'champion') this.hide();
  }

  hide(): void {
    this.visible = false;
    this.root.hidden = true;
  }
}
