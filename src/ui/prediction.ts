// The "predict the winner" game: helpers for the scoreboard. Viewers can pick a winner during
// the first 12 seconds of a match; the engine tracks correct / total / streak.

import type { Config } from '../sim/config';
import type { GameState } from '../sim/types';

export function canPick(state: GameState, cfg: Config, started: boolean): boolean {
  return started && state.phase === 'playing' && state.clock < cfg.predictionWindow;
}

export function predictionText(state: GameState, cfg: Config, started: boolean): string {
  const p = state.prediction;
  if (p.total > 0) return `Your picks: ${p.correct} of ${p.total} right · streak ${p.streak}`;
  return canPick(state, cfg, started)
    ? `Pick a winner now: picks lock at ${cfg.predictionWindow} seconds`
    : `Predict the winner in the first ${cfg.predictionWindow} seconds of each match`;
}
