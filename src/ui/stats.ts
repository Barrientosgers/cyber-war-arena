// The Stats page: win rate by doctrine, a heatmap of how well each nation's techniques work,
// average match length, and alliance / betrayal counts. Plain DOM and CSS, no chart library.
// The heatmap shows the percentage as text in every cell, so it never relies on color alone.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { TECHNIQUES } from '../sim/data/techniques';
import { NATION_IDS, TECH_IDS, rate, summarize, type Stats } from '../storage/stats';
import { esc } from './dom';

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/**
 * The heatmap cells are translucent dark green over the dark card, with white text. The green is
 * dark enough that white text keeps at least 4.5:1 contrast even at full strength (a brighter
 * green would make neither white nor black text readable in the middle of the range).
 */
export const HEAT_RGB = [21, 128, 61] as const;

/** Cell opacity for a success rate between 0 and 1. */
export function heatAlpha(successRate: number): number {
  return 0.15 + successRate * 0.85;
}

function tile(label: string, value: string): string {
  return `<div class="stat-tile"><p class="stat-value">${esc(value)}</p><p class="stat-label">${esc(label)}</p></div>`;
}

export function renderStats(root: HTMLElement, stats: Stats): void {
  const summary = summarize(stats);

  if (stats.matches === 0) {
    root.innerHTML = `
      <h2 id="viewTitle" tabindex="-1">Stats</h2>
      <p class="lead">No finished matches yet. Watch a few matches and come back: this page fills in as the nations fight.</p>`;
    return;
  }

  const doctrineRows = summary.doctrineRates
    .map((d) => {
      const width = d.rate === null ? 0 : Math.round(d.rate * 100);
      const label = d.rate === null ? 'not used yet' : `${percent(d.rate)} (${d.won} of ${d.used})`;
      return `<tr><th scope="row">${esc(DOCTRINES[d.doctrine].name)}</th>
        <td class="bar-cell"><div class="dbar" role="presentation"><div style="width:${width}%;background:var(--a)"></div></div></td>
        <td class="num">${esc(label)}</td></tr>`;
    })
    .join('');

  const heatHead = TECH_IDS.map(
    (t) => `<th scope="col" title="${esc(TECHNIQUES[t].name)}">${esc(TECHNIQUES[t].name)}</th>`,
  ).join('');
  const heatRows = NATION_IDS.map((nation) => {
    const def = nationDef(nation);
    const cells = TECH_IDS.map((tech) => {
      const counter = stats.attacks[nation][tech];
      const r = rate(counter);
      if (r === null) return `<td class="heat empty" title="Never tried">–</td>`;
      const alpha = heatAlpha(r).toFixed(2);
      return `<td class="heat" style="background:rgba(${HEAT_RGB.join(',')},${alpha})" title="${counter.successes} of ${counter.attempts} attacks worked">${percent(r)}<span class="n">${counter.attempts}</span></td>`;
    }).join('');
    return `<tr><th scope="row" style="color:${def.color}">${esc(def.name)}</th>${cells}</tr>`;
  }).join('');

  const averageText =
    summary.averageSeconds === null ? '–' : `${summary.averageSeconds.toFixed(1)} s`;
  root.innerHTML = `
    <h2 id="viewTitle" tabindex="-1">Stats</h2>
    <p class="lead">Totals for every match you have watched on this device, across seasons. They are kept separately from your saved game, so "New season" does not erase them.</p>
    <div class="stat-tiles">
      ${tile('Matches played', String(stats.matches))}
      ${tile('Average match length', averageText)}
      ${tile('Seasons finished', String(stats.seasons))}
      ${tile('Alliances formed', String(stats.alliances))}
      ${tile('Betrayals', String(stats.betrayals))}
      ${tile('Wins by theft / ransom', `${stats.exfil} / ${stats.ransom}`)}
    </div>

    <h3 class="section">Win rate by doctrine</h3>
    <div class="card table-wrap"><table class="stat-table">
      <caption class="sr-only">How often each doctrine won the matches it was used in</caption>
      <tbody>${doctrineRows}</tbody>
    </table></div>

    <h3 class="section">Technique success by nation</h3>
    <p class="ts">Each cell is the share of that nation's attempts that worked. The small number is how many attempts that is. Brighter green means it works more often.</p>
    <div class="card table-wrap"><table class="heat-table">
      <caption class="sr-only">Technique success rate for each attacking nation</caption>
      <thead><tr><td></td>${heatHead}</tr></thead>
      <tbody>${heatRows}</tbody>
    </table></div>`;
}
