// War rooms: one card per nation showing what it has learned. Refreshed a few times per second.

import { nationDef } from '../sim/config';
import { DEFENSES, DEFENSE_KEYS } from '../sim/data/defenses';
import { DOCTRINES } from '../sim/data/doctrines';
import { ATTACK_TECHS, FAVORITE_TECHS, TECHNIQUES } from '../sim/data/techniques';
import type { GameState, Nation, TechKey } from '../sim/types';
import { esc, pct } from './dom';

function bars(rows: { label: string; value: number }[], color: string): string {
  return rows
    .map(
      (r) =>
        `<div class="row2"><span>${esc(r.label)}</span><div class="bar"><div style="width:${pct(r.value)};background:${color}"></div></div></div>`,
    )
    .join('');
}

const techLabel = (nation: Nation, k: TechKey, prefix = ''): string =>
  `${prefix}${TECHNIQUES[k].name}${nation.ver[k] > 1 ? ` v${nation.ver[k]}` : ''}`;

export class WarRooms {
  constructor(private readonly root: HTMLElement) {}

  update(state: GameState): void {
    this.root.innerHTML = state.nations.map((n) => this.card(n, state)).join('');
  }

  private card(nation: Nation, state: GameState): string {
    const def = nationDef(nation.id);
    const upgrades = Object.values(nation.ver).reduce((sum, v) => sum + v - 1, 0);
    const topWeight = Math.max(...ATTACK_TECHS.map((k) => nation.w[k]));
    const favorites = [...ATTACK_TECHS].sort((a, b) => nation.w[b] - nation.w[a]).slice(0, 5);
    const defenses = [...ATTACK_TECHS].sort((a, b) => nation.def[b] - nation.def[a]).slice(0, 5);
    const topHabit = Math.max(...DEFENSE_KEYS.map((k) => nation.dw[k]));
    const habits = [...DEFENSE_KEYS].sort((a, b) => nation.dw[b] - nation.dw[a]).slice(0, 3);
    const ally = nation.ally ? nationDef(nation.ally).name : null;

    // "Intel": for each rival, the technique this nation believes is that rival's weakest spot.
    const intel = state.nations
      .filter((rival) => rival.id !== nation.id)
      .map((rival) => {
        const belief = nation.bel[rival.id];
        const weakest = [...FAVORITE_TECHS].sort((p, q) => belief[p] - belief[q])[0] as TechKey;
        return `<div class="row2"><span>${esc(nationDef(rival.id).name)}: ${esc(TECHNIQUES[weakest].name)}</span><div class="bar"><div style="width:${pct(1 - belief[weakest as keyof typeof belief])};background:${nationDef(rival.id).color}"></div></div></div>`;
      })
      .join('');

    return `<div class="card" style="border-top:3px solid ${def.color}">
      <h3 style="color:${def.color}"><span class="letter" style="background:${def.color}" aria-hidden="true">${def.letter}</span>${esc(def.name)} war room</h3>
      <p class="ts nomargin">Doctrine: <b class="ink">${esc(DOCTRINES[nation.doc].name)}</b> · ${upgrades} weapons upgraded${ally ? ` · Allied with ${esc(ally)}` : ''}</p>
      <div class="lab">Favorite attacks</div>${bars(
        favorites.map((k) => ({ label: techLabel(nation, k), value: nation.w[k] / topWeight })),
        def.color,
      )}
      <div class="lab">Strongest defenses</div>${bars(
        defenses.map((k) => ({ label: techLabel(nation, k, 'vs '), value: nation.def[k] })),
        '#E8EDF2',
      )}
      <div class="lab">Intel: weakest spot it has found in each rival</div>${intel}
      <div class="lab">Defense habits it has learned</div>${bars(
        habits.map((k) => ({ label: DEFENSES[k].name, value: nation.dw[k] / topHabit })),
        '#86EFAC',
      )}
    </div>`;
  }
}
