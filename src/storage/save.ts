// Saving and loading with localStorage (the only storage this site uses; no cookies, no tracking).
//
// What is saved: the whole game state (season, match, wins, champions, prediction record, what
// every nation has learned) plus the viewer's preferences. Everything is plain JSON, so a game
// restored from a save continues exactly as if it had never been interrupted.
//
// Saved data comes from outside our code (a browser can hold stale or edited data), so loading
// checks its shape and quietly ignores anything unexpected instead of crashing.

import type { AgentMode } from '../sim/agents';
import type { GameState } from '../sim/types';

export const SAVE_KEY = 'cyber-war-arena:save';
export const SAVE_VERSION = 1;

export interface Prefs {
  speed: number;
  sound: boolean;
  volume: number;
  /** Extra "reduced effects" on top of the system setting (no shake, zoom or glitch). */
  reducedEffects: boolean;
  /** Show MITRE ATT&CK IDs in captions, the replay and reports. */
  showMitre: boolean;
  /** Rookie = start from zero; Veteran = start with experience from self-play training. */
  agents: AgentMode;
  /** Optional local AI narrator (Ollama). Off unless the viewer turns it on. */
  ollama: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  speed: 1,
  sound: false,
  volume: 1,
  reducedEffects: false,
  showMitre: true,
  agents: 'rookie',
  ollama: false,
};

export interface LoadedGame {
  state: GameState;
  prefs: Prefs;
}

const PHASES = new Set(['playing', 'intermission', 'champion']);
const NATION_IDS = ['aurora', 'ember', 'nyx'];

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** True when `value` looks like a game state this version of the code can continue. */
export function isGameState(value: unknown): value is GameState {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<string, unknown>;
  if (!isNumber(s.seed) || !isNumber(s.rngState)) return false;
  if (!isNumber(s.season) || !isNumber(s.match) || !isNumber(s.clock)) return false;
  if (!isNumber(s.phaseTimer) || !isNumber(s.allianceTimer) || !isNumber(s.nextPacketId)) {
    return false;
  }
  if (typeof s.phase !== 'string' || !PHASES.has(s.phase)) return false;
  if (!Array.isArray(s.packets) || !Array.isArray(s.champions)) return false;
  if (typeof s.prediction !== 'object' || s.prediction === null) return false;
  const nations: unknown = s.nations;
  if (!Array.isArray(nations) || nations.length !== NATION_IDS.length) return false;
  return NATION_IDS.every((id, i) => {
    const nation = nations[i] as Record<string, unknown> | undefined;
    return (
      nation?.id === id &&
      typeof nation.w === 'object' &&
      typeof nation.def === 'object' &&
      typeof nation.held === 'object' &&
      typeof nation.path === 'object'
    );
  });
}

/** Keep only preference values that make sense; fall back to the defaults for the rest. */
export function cleanPrefs(value: unknown): Prefs {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const speeds = [0.5, 1, 2, 4, 8];
  return {
    speed: isNumber(v.speed) && speeds.includes(v.speed) ? v.speed : DEFAULT_PREFS.speed,
    sound: typeof v.sound === 'boolean' ? v.sound : DEFAULT_PREFS.sound,
    volume: isNumber(v.volume) ? Math.min(1, Math.max(0, v.volume)) : DEFAULT_PREFS.volume,
    reducedEffects:
      typeof v.reducedEffects === 'boolean' ? v.reducedEffects : DEFAULT_PREFS.reducedEffects,
    showMitre: typeof v.showMitre === 'boolean' ? v.showMitre : DEFAULT_PREFS.showMitre,
    agents: v.agents === 'veteran' ? 'veteran' : 'rookie',
    ollama: v.ollama === true,
  };
}

/** The storage to use. Some browsers block localStorage entirely (private mode), so this can fail. */
function defaultStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Save the game. Returns false if the browser refused (full or blocked storage). */
export function saveGame(
  state: GameState,
  prefs: Prefs,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, game: state, prefs }));
    return true;
  } catch {
    return false;
  }
}

/** Load the saved game, or null if there is none or it cannot be used. */
export function loadGame(storage: Storage | null = defaultStorage()): LoadedGame | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return null;
    const data = JSON.parse(text) as { version?: unknown; game?: unknown; prefs?: unknown };
    if (data.version !== SAVE_VERSION || !isGameState(data.game)) return null;
    return { state: data.game, prefs: cleanPrefs(data.prefs) };
  } catch {
    return null;
  }
}

/** Only the preferences, for when there is no saved game (or the game is not being restored). */
export function loadPrefs(storage: Storage | null = defaultStorage()): Prefs {
  if (!storage) return DEFAULT_PREFS;
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return DEFAULT_PREFS;
    return cleanPrefs((JSON.parse(text) as { prefs?: unknown }).prefs);
  } catch {
    return DEFAULT_PREFS;
  }
}

export function clearGame(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    // Nothing to do.
  }
}
