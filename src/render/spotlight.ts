// Spotlight / follow mode (stretch feature B9.8): pure helpers that decide which events belong to
// the nation being followed and where the camera should look. No drawing happens here.

import type { SimEvent } from '../sim/events';
import type { NationId, NodeId } from '../sim/types';

/** Event fields that hold a nation id. (`pick`, the viewer's prediction, is deliberately not one.) */
const NATION_FIELDS = [
  'attacker',
  'defender',
  'nation',
  'winner',
  'loser',
  'a',
  'b',
  'betrayer',
  'victim',
  'from',
  'to',
  'champion',
  'leader',
] as const;

/** Does this event involve the nation (as attacker, defender, ally, winner, ...)? */
export function involvesNation(event: SimEvent, nation: NationId): boolean {
  const fields = event as unknown as Record<string, unknown>;
  // `from` is a machine (or null) in attackLaunched, and a nation in intelShared. Machine ids never
  // equal a nation id, so comparing against the nation id is safe for every field.
  return NATION_FIELDS.some((key) => fields[key] === nation);
}

/** A place on the map that an event is "about": whose network, and which machine. */
export interface FocusSpot {
  nation: NationId;
  node: NodeId | 'honey';
}

/** Where the camera should look for events that happen at a machine, or null. */
export function focusSpot(event: SimEvent): FocusSpot | null {
  switch (event.type) {
    case 'attackLaunched':
    case 'breach':
    case 'blocked':
    case 'detected':
    case 'evasion':
      return { nation: event.defender, node: event.target };
    case 'persistence':
      return { nation: event.defender, node: event.node };
    case 'honeypotTrap':
      return { nation: event.defender, node: 'honey' };
    case 'ransomRestored':
      return { nation: event.defender, node: 'db' };
    case 'huntStarted':
      return { nation: event.nation, node: event.node };
    case 'segmented':
      return { nation: event.nation, node: 'file' };
    default:
      return null;
  }
}

/** A gentle zoom for followed events (the big-event zooms are 1.35 to 1.45). */
export const FOLLOW_ZOOM = 1.22;
