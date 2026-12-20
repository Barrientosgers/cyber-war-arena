// The arena: plays seeded seasons with one "challenger" agent against a field of opponents and
// counts how often the challenger wins. Both the trainer (train.ts) and the final test use it, so
// "win rate" always means the same thing.
//
// Setup of every game: three nations, one seat for the challenger and two for opponents
// (null = Rookie). The challenger's seat rotates season by season, so no nation or position is
// favored. One game = a 7-match season: nations keep what they learn between matches, exactly as
// in the real game.

import type { AgentParams, AgentSetup } from '../src/sim/agents';
import { Engine } from '../src/sim/engine';
import type { NationId } from '../src/sim/types';

const SEATS: NationId[] = ['aurora', 'ember', 'nyx'];
const SEASON_LENGTH = 7;
/** Stop a match that has not ended after this many simulated seconds (counted as nobody winning). */
const MATCH_TIMEOUT_SECONDS = 600;

export type Opponent = AgentParams | null;

export interface SeriesResult {
  matches: number;
  /** Matches the challenger won. */
  wins: number;
  /** wins / matches (0 if no match was played). */
  rate: number;
}

/**
 * Play `matches` matches (in seasons of 7; the last season may stop early) and count the
 * challenger's wins. `baseSeed` makes the whole series repeatable.
 */
export function playSeries(options: {
  challenger: AgentParams | null;
  field: [Opponent, Opponent];
  baseSeed: number;
  matches: number;
}): SeriesResult {
  const { challenger, field, baseSeed, matches } = options;
  let played = 0;
  let wins = 0;
  for (let season = 0; played < matches; season++) {
    const seatIndex = season % SEATS.length;
    const seat = SEATS[seatIndex] as NationId;
    const agents: AgentSetup = {};
    if (challenger) agents[seat] = challenger;
    const others = SEATS.filter((id) => id !== seat);
    others.forEach((id, i) => {
      const params = field[i as 0 | 1];
      if (params) agents[id] = params;
    });

    const engine = new Engine({ seed: baseSeed + season * 7919, agents });
    engine.begin();
    for (let m = 0; m < SEASON_LENGTH && played < matches; m++) {
      if (!engine.runMatch(MATCH_TIMEOUT_SECONDS)) {
        played += 1; // a stuck match counts as played, with no winner
        break;
      }
      played += 1;
      if (engine.state.lastResult?.winner === seat) wins += 1;
      engine.skipIntermission();
    }
  }
  return { matches: played, wins, rate: played > 0 ? wins / played : 0 };
}
