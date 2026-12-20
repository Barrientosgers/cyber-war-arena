// The Learn page: how the AI thinks, plus a glossary card for every technique and defense.
// All text comes from the data files (techniques, defenses, doctrines), so it cannot drift away
// from what the simulation really does.

import { CONFIG } from '../sim/config';
import { DEFENSES } from '../sim/data/defenses';
import { DOCTRINES } from '../sim/data/doctrines';
import { TECHNIQUES } from '../sim/data/techniques';
import type { TechStage } from '../sim/types';
import { esc } from './dom';

const STAGE_LABEL: Record<TechStage, string> = {
  entry: 'Getting in',
  lateral: 'Moving around',
  utility: 'Staying hidden',
  special: 'Special',
  exfil: 'The goal',
};

/** A small loop diagram: beliefs -> planner -> move -> result -> beliefs. */
const DIAGRAM = `
<svg viewBox="0 0 640 150" role="img" aria-labelledby="loopTitle loopDesc" class="loop">
  <title id="loopTitle">The learning loop</title>
  <desc id="loopDesc">Beliefs feed the planner, the planner picks a move, the move has a result, and the result updates the beliefs.</desc>
  <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8A97A5"/></marker></defs>
  <g font-family="Chakra Petch, sans-serif" font-size="15" font-weight="600" text-anchor="middle" fill="#E8EDF2">
    <rect x="6" y="40" width="130" height="54" rx="10" fill="#151D26" stroke="#22D3EE"/><text x="71" y="72">Beliefs</text>
    <rect x="176" y="40" width="130" height="54" rx="10" fill="#151D26" stroke="#A78BFA"/><text x="241" y="72">Planner</text>
    <rect x="346" y="40" width="130" height="54" rx="10" fill="#151D26" stroke="#FB923C"/><text x="411" y="72">Move</text>
    <rect x="506" y="40" width="130" height="54" rx="10" fill="#151D26" stroke="#4ADE80"/><text x="571" y="72">Result</text>
  </g>
  <g stroke="#8A97A5" stroke-width="2" fill="none" marker-end="url(#arrow)">
    <path d="M138 67H172"/><path d="M308 67H342"/><path d="M478 67H502"/>
    <path d="M571 96V128H71V98"/>
  </g>
  <text x="321" y="122" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" fill="#B8C3CE">what happened is remembered</text>
</svg>`;

export function renderLearn(root: HTMLElement): void {
  const p = CONFIG.planner;
  const techniqueCards = Object.values(TECHNIQUES)
    .map(
      (t) => `
      <article class="card learn-card">
        <p class="stage-tag">${esc(STAGE_LABEL[t.stage])}</p>
        <h3>${esc(t.name)}</h3>
        <p class="mitre-line"><a href="https://attack.mitre.org/techniques/${t.mitre}/" target="_blank" rel="noopener noreferrer">MITRE ${esc(t.mitre)}<span class="sr-only"> (opens in a new tab)</span></a></p>
        <p>${esc(t.learn)}</p>
        <p class="stop"><b>How defenders stop it:</b> ${esc(t.det)}</p>
      </article>`,
    )
    .join('');
  const defenseCards = Object.values(DEFENSES)
    .map(
      (d) => `
      <article class="card learn-card">
        <h3>${esc(d.name)}</h3>
        <p>${esc(d.learn)}</p>
      </article>`,
    )
    .join('');
  const doctrineCards = Object.values(DOCTRINES)
    .map(
      (d) => `
      <article class="card learn-card">
        <h3>${esc(d.name)}</h3>
        <p><i>${esc(d.motto)}</i></p>
      </article>`,
    )
    .join('');

  root.innerHTML = `
    <h2 id="viewTitle" tabindex="-1">Learn</h2>
    <p class="lead">Everything the three AI nations use, in plain English. The attacks are modeled on real <a href="https://attack.mitre.org/" target="_blank" rel="noopener noreferrer">MITRE ATT&amp;CK<span class="sr-only"> (opens in a new tab)</span></a> techniques, and the defenses are the real habits that stop them. Nothing here explains how to attack a real system.</p>

    <h3 class="section">How the AI thinks</h3>
    <div class="card explain">
      ${DIAGRAM}
      <dl>
        <dt>Beliefs</dt>
        <dd>For every rival and every technique, a nation keeps a guess of how well that rival defends against it. Guesses start low (${Math.round(CONFIG.nation.startBelief * 100)}%), because an unknown defense looks weak. A success lowers the guess, a failure raises it, and being caught raises it a little more.</dd>
        <dt>Planner</dt>
        <dd>To pick a move, a nation lists every technique it could use against every machine it can reach, and gives each one a score: <b>chance of success × value of the target, minus a penalty for the risk of being noticed</b>, plus a small bonus for techniques that have worked before.</dd>
        <dt>Exploration</dt>
        <dd>Always choosing the top score would make a nation predictable. About ${Math.round(p.explorationRate * 100)}% of the time it tries a random move instead, and otherwise it chooses among the best moves with a "softmax" (a weighted dice roll, temperature ${p.temperature}) that still favors the highest scores. That is how it discovers a weakness it did not know about.</dd>
        <dt>Doctrine</dt>
        <dd>Before every match each nation picks a play style. The choice is weighted by how well each style has worked for it so far, so nations drift toward what wins.</dd>
        <dt>Learning</dt>
        <dd>After every match the loser hardens against the attack that beat it, and the winner leans into what worked. Weapons can even improve into new versions (v2, v3), which is why the arms race never stops.</dd>
      </dl>
    </div>

    <h3 class="section">Doctrines (play styles)</h3>
    <div class="learn-grid">${doctrineCards}</div>

    <h3 class="section">Attack techniques</h3>
    <div class="learn-grid">${techniqueCards}</div>

    <h3 class="section">Defenses</h3>
    <div class="learn-grid">${defenseCards}</div>`;
}
