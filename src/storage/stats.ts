// Long-term statistics for the Stats page: win rate by doctrine, how often each nation's
// techniques succeed, match length, alliances and betrayals.
//
// They are kept under their own localStorage key, separate from the saved game, so starting a
// "New season" does not erase the history. Like the game save, loading checks the shape of the
// data and ignores anything unexpected.

import type { SimEvent } from '../sim/events';
import type { DoctrineKey, NationId, TechKey } from '../sim/types';

export const STATS_KEY = 'cyber-war-arena:stats';
export const STATS_VERSION = 1;

export const NATION_IDS: NationId[] = ['aurora', 'ember', 'nyx'];
export const DOCTRINE_IDS: DoctrineKey[] = ['blitz', 'stealth', 'fortress', 'hunter'];
export const TECH_IDS: TechKey[] = [
  'phish',
  'exploit',
  'spray',
  'supply',
  'creds',
  'pth',
  'privesc',
  'evade',
  'persist',
  'zeroday',
  'exfil',
  'ransom',
];

export interface Counter {
  attempts: number;
  successes: number;
}

export interface Stats {
  version: number;
  matches: number;
  /** Total simulated seconds of all finished matches. */
  seconds: number;
  seasons: number;
  alliances: number;
  betrayals: number;
  exfil: number;
  ransom: number;
  /** How many matches each doctrine was used in, and how many of those it won. */
  doctrines: Record<DoctrineKey, { used: number; won: number }>;
  /** attacks[nation][technique]: how often that nation tried it and how often it worked. */
  attacks: Record<NationId, Record<TechKey, Counter>>;
}

export function emptyStats(): Stats {
  const attacks = {} as Stats['attacks'];
  for (const nation of NATION_IDS) {
    attacks[nation] = {} as Record<TechKey, Counter>;
    for (const tech of TECH_IDS) attacks[nation][tech] = { attempts: 0, successes: 0 };
  }
  const doctrines = {} as Stats['doctrines'];
  for (const doctrine of DOCTRINE_IDS) doctrines[doctrine] = { used: 0, won: 0 };
  return {
    version: STATS_VERSION,
    matches: 0,
    seconds: 0,
    seasons: 0,
    alliances: 0,
    betrayals: 0,
    exfil: 0,
    ransom: 0,
    doctrines,
    attacks,
  };
}

/** Add one simulation event to the statistics (does nothing for events that do not count). */
export function applyEvent(stats: Stats, e: SimEvent): void {
  switch (e.type) {
    case 'attackResolved': {
      const counter = stats.attacks[e.attacker][e.tech];
      counter.attempts += 1;
      if (e.success) counter.successes += 1;
      break;
    }
    case 'matchWon':
      stats.matches += 1;
      stats.seconds += e.time;
      if (e.how === 'ransom') stats.ransom += 1;
      else stats.exfil += 1;
      break;
    case 'allianceFormed':
      stats.alliances += 1;
      break;
    case 'betrayal':
      stats.betrayals += 1;
      break;
    case 'seasonWon':
      stats.seasons += 1;
      break;
    default:
      break;
  }
}

/**
 * Count the doctrines of one finished match: every nation's doctrine was "used", and the winner's
 * also "won". This is done once per finished match (not when doctrines are announced), so
 * reloading the page in the middle of a match cannot count it twice.
 */
export function recordDoctrines(
  stats: Stats,
  doctrines: Record<NationId, DoctrineKey>,
  winner: NationId,
): void {
  for (const nation of NATION_IDS) stats.doctrines[doctrines[nation]].used += 1;
  stats.doctrines[doctrines[winner]].won += 1;
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Check that parsed JSON has the shape of Stats (every counter present and a sane number). */
export function isStats(value: unknown): value is Stats {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<string, unknown>;
  if (s.version !== STATS_VERSION) return false;
  for (const key of [
    'matches',
    'seconds',
    'seasons',
    'alliances',
    'betrayals',
    'exfil',
    'ransom',
  ]) {
    if (!isNumber(s[key])) return false;
  }
  const doctrines = s.doctrines as Record<string, Record<string, unknown>> | undefined;
  if (!doctrines) return false;
  for (const d of DOCTRINE_IDS) {
    if (!isNumber(doctrines[d]?.used) || !isNumber(doctrines[d]?.won)) return false;
  }
  const attacks = s.attacks as Record<string, Record<string, Record<string, unknown>>> | undefined;
  if (!attacks) return false;
  for (const n of NATION_IDS) {
    for (const t of TECH_IDS) {
      if (!isNumber(attacks[n]?.[t]?.attempts) || !isNumber(attacks[n]?.[t]?.successes)) {
        return false;
      }
    }
  }
  return true;
}

function defaultStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadStats(storage: Storage | null = defaultStorage()): Stats {
  if (!storage) return emptyStats();
  try {
    const text = storage.getItem(STATS_KEY);
    if (!text) return emptyStats();
    const data: unknown = JSON.parse(text);
    return isStats(data) ? data : emptyStats();
  } catch {
    return emptyStats();
  }
}

export function saveStats(stats: Stats, storage: Storage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STATS_KEY, JSON.stringify(stats));
    return true;
  } catch {
    return false;
  }
}

export function clearStats(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(STATS_KEY);
  } catch {
    // Nothing to do.
  }
}

/** The numbers the Stats page shows, derived from the raw counters. */
export function summarize(stats: Stats): {
  averageSeconds: number | null;
  doctrineRates: { doctrine: DoctrineKey; used: number; won: number; rate: number | null }[];
} {
  return {
    averageSeconds: stats.matches > 0 ? stats.seconds / stats.matches : null,
    doctrineRates: DOCTRINE_IDS.map((doctrine) => {
      const { used, won } = stats.doctrines[doctrine];
      return { doctrine, used, won, rate: used > 0 ? won / used : null };
    }),
  };
}

/** Success rate of a counter, or null when it was never tried. */
export function rate(counter: Counter): number | null {
  return counter.attempts > 0 ? counter.successes / counter.attempts : null;
}
