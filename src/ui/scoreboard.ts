// The esports-style scoreboard: season and match, match clock, prediction record, and one card per
// nation with wins, doctrine, status chips, a momentum bar and an "under attack" bar.
//
// Mentor note: the cards are built once and then only their text and bar widths are updated, so
// the pick buttons keep keyboard focus while the numbers change underneath them.

import { NATIONS, nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { TECHNIQUES } from '../sim/data/techniques';
import type { Engine } from '../sim/engine';
import { favoriteTech, progress } from '../sim/nation';
import type { Nation, NationId } from '../sim/types';
import { esc, pct } from './dom';
import { canPick, predictionText } from './prediction';

/** Momentum halves roughly every 10 seconds. */
const MOMENTUM_DECAY_PER_SECOND = Math.log(2) / 10;

interface CardRefs {
  wins: HTMLElement;
  chips: HTMLElement;
  momentum: HTMLElement;
  danger: HTMLElement;
  pick: HTMLButtonElement;
  follow: HTMLButtonElement;
  card: HTMLElement;
}

/** Momentum: recent breaches raise it, recent evictions and blocked attacks lower it. */
export class Momentum {
  private values: Record<NationId, number> = { aurora: 0, ember: 0, nyx: 0 };

  constructor(engine: Engine) {
    engine.bus.onAny((e) => {
      switch (e.type) {
        case 'breach':
          this.values[e.attacker] += 1;
          break;
        case 'persistence':
        case 'evasion':
          this.values[e.attacker] += 0.5;
          break;
        case 'evicted':
          this.values[e.attacker] -= 1;
          break;
        case 'blocked':
          this.values[e.attacker] -= 0.2;
          break;
        default:
          break;
      }
    });
  }

  decay(simSeconds: number): void {
    const factor = Math.exp(-MOMENTUM_DECAY_PER_SECOND * simSeconds);
    for (const id of Object.keys(this.values) as NationId[]) this.values[id] *= factor;
  }

  reset(): void {
    this.values = { aurora: 0, ember: 0, nyx: 0 };
  }

  /** 0 to 1, with 0.5 meaning "neutral". */
  level(id: NationId): number {
    return 0.5 + 0.5 * Math.tanh(this.values[id] / 3);
  }
}

export class Scoreboard {
  readonly momentum: Momentum;
  private cards = new Map<NationId, CardRefs>();
  private started = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly labels: { match: HTMLElement; clock: HTMLElement; prediction: HTMLElement },
    private readonly engine: Engine,
    onPick: (id: NationId) => void,
    onFollow: (id: NationId) => void,
  ) {
    this.momentum = new Momentum(engine);
    this.root.innerHTML = '';
    for (const def of NATIONS) {
      const card = document.createElement('div');
      card.className = 'tm';
      card.style.borderTopColor = def.color;
      card.innerHTML = `
        <div class="tmh">
          <div class="emb" style="background:${def.color}" aria-hidden="true">${def.letter}</div>
          <div class="tnm" style="color:${def.color}">${esc(def.name)}</div>
          <div class="wins" data-wins>0</div>
        </div>
        <div class="chips" data-chips></div>
        <div class="ts">Momentum</div>
        <div class="dbar mbar" role="presentation"><div data-momentum style="background:${def.color}"></div></div>
        <div class="ts">Under attack</div>
        <div class="dbar" role="presentation"><div data-danger></div></div>
        <button type="button" class="pick" hidden>Pick to win</button>
        <button type="button" class="follow" aria-pressed="false">Follow</button>`;
      const pick = card.querySelector<HTMLButtonElement>('.pick') as HTMLButtonElement;
      pick.setAttribute('aria-label', `Pick ${def.name} to win this match`);
      pick.addEventListener('click', () => onPick(def.id));
      const follow = card.querySelector<HTMLButtonElement>('.follow') as HTMLButtonElement;
      follow.setAttribute(
        'aria-label',
        `Follow ${def.name}: the camera and command channel focus on it`,
      );
      follow.addEventListener('click', () => onFollow(def.id));
      this.root.append(card);
      this.cards.set(def.id, {
        wins: card.querySelector('[data-wins]') as HTMLElement,
        chips: card.querySelector('[data-chips]') as HTMLElement,
        momentum: card.querySelector('[data-momentum]') as HTMLElement,
        danger: card.querySelector('[data-danger]') as HTMLElement,
        pick,
        follow,
        card,
      });
    }
  }

  /** Show which nation is being followed (spotlight mode), or none. */
  setFollowing(id: NationId | null): void {
    for (const [nationId, refs] of this.cards) {
      const on = nationId === id;
      refs.follow.setAttribute('aria-pressed', String(on));
      refs.follow.textContent = on ? 'Following' : 'Follow';
      refs.follow.classList.toggle('on', on);
      refs.card.classList.toggle('followed', on);
      const name = nationDef(nationId).name;
      refs.follow.setAttribute(
        'aria-label',
        on
          ? `Stop following ${name}`
          : `Follow ${name}: the camera and command channel focus on it`,
      );
    }
  }

  setStarted(started: boolean): void {
    this.started = started;
  }

  update(): void {
    const { state, cfg } = this.engine;
    const minutes = Math.floor(state.clock / 60);
    const seconds = Math.floor(state.clock % 60);
    this.labels.match.textContent = `Season ${state.season} · Match ${state.match} of ${cfg.seasonLength}`;
    this.labels.clock.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    this.labels.prediction.textContent = predictionText(state, cfg, this.started);

    const pickable = canPick(state, cfg, this.started);
    for (const nation of state.nations) {
      const refs = this.cards.get(nation.id) as CardRefs;
      refs.wins.textContent = String(nation.wins);
      refs.wins.setAttribute('aria-label', `${nation.wins} wins`);
      const chips = this.chips(nation);
      if (refs.chips.innerHTML !== chips) refs.chips.innerHTML = chips;
      refs.momentum.style.width = pct(this.momentum.level(nation.id));
      const danger = Math.max(
        ...state.nations.filter((x) => x.id !== nation.id).map((x) => progress(x, nation)),
      );
      refs.danger.style.width = pct(danger / 10);

      const picked = state.prediction.pick === nation.id;
      refs.pick.hidden = !(pickable || picked);
      refs.pick.disabled = !pickable;
      refs.pick.classList.toggle('on', picked);
      refs.pick.textContent = picked ? 'Your pick' : 'Pick to win';
    }
  }

  private chips(nation: Nation): string {
    const chips = [
      DOCTRINES[nation.doc].name,
      `Fav: ${TECHNIQUES[favoriteTech(nation)].name}`,
      nation.ally ? `Allied with ${nationDef(nation.ally).name}` : '',
      nation.focusN > 0 ? 'Betrayer' : '',
      nation.honey > 0 ? 'Honeypot up' : '',
      nation.seg > 0 ? 'Segmented' : '',
      nation.backup ? 'Backed up' : '',
    ].filter(Boolean);
    return chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('');
  }
}
