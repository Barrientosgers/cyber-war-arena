// A text description of the stage for screen readers: the canvas is a picture, so this says what
// the picture shows (who holds which machines, who is allied). It is rebuilt from the game state
// and only written to the page when the words change.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { NODES } from '../sim/data/network';
import type { GameState, NationId } from '../sim/types';

const IDS: NationId[] = ['aurora', 'ember', 'nyx'];

function machines(count: number): string {
  return `${count} machine${count === 1 ? '' : 's'}`;
}

/** One sentence per nation, plus a summary of the match so far. */
export function describeStage(state: GameState): string {
  const parts: string[] = [
    `Map of three AI nations' networks. Season ${state.season}, match ${state.match}.`,
  ];
  for (const id of IDS) {
    const nation = state.nations.find((n) => n.id === id);
    if (!nation) continue;
    const name = nationDef(id).name;
    const doctrine = DOCTRINES[nation.doc].name;
    const ally = nation.ally ? `, allied with ${nationDef(nation.ally).name}` : '';
    const footholds = IDS.filter((enemy) => enemy !== id)
      .map((enemy) => ({ enemy, nodes: nation.held[enemy] }))
      .filter(({ nodes }) => nodes.length > 0)
      .map(
        ({ enemy, nodes }) =>
          `holds ${nodes.map((n) => NODES[n].name).join(', ')} inside ${nationDef(enemy).name}`,
      );
    parts.push(
      `${name} (${doctrine}, ${nation.wins} win${nation.wins === 1 ? '' : 's'}${ally}) ` +
        (footholds.length > 0 ? footholds.join('; ') : 'holds no machines in rival networks') +
        '.',
    );
  }
  const total = state.nations.reduce(
    (sum, n) => sum + IDS.reduce((s, enemy) => s + n.held[enemy].length, 0),
    0,
  );
  parts.push(`${machines(total)} currently captured in total.`);
  if (state.phase === 'intermission' && state.lastResult) {
    parts.push(`${nationDef(state.lastResult.winner).name} just won the match.`);
  }
  return parts.join(' ');
}
