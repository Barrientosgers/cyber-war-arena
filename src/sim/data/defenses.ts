// The 6 defensive actions (B6.4). Rules for each live in defender.ts.

import type { DefenseKey } from '../types';

export interface Defense {
  key: DefenseKey;
  name: string;
  /** Plain-English summary for the Learn page. */
  learn: string;
}

export const DEFENSES: Record<DefenseKey, Defense> = {
  patch: {
    key: 'patch',
    name: 'Patch systems',
    learn:
      'Install security updates quickly so known weaknesses are closed before anyone uses them. It is the most basic and most effective habit.',
  },
  hunt: {
    key: 'hunt',
    name: 'Threat hunt',
    learn:
      'Do not wait for an alarm. Defenders actively search their own network for signs that someone is already inside, then remove them.',
  },
  honeypot: {
    key: 'honeypot',
    name: 'Deploy honeypot',
    learn:
      'A decoy system that no real user needs. Anyone who touches it is suspicious, and the defenders learn how the attacker works.',
  },
  segment: {
    key: 'segment',
    name: 'Segment network',
    learn:
      'Split the network into zones with limited paths between them, so an intruder in one area cannot freely reach the most valuable systems.',
  },
  rotate: {
    key: 'rotate',
    name: 'Rotate credentials',
    learn:
      'Reset passwords and keys. Anything an attacker stole stops working, at the cost of some disruption for real users.',
  },
  backup: {
    key: 'backup',
    name: 'Make backups',
    learn:
      'Keep copies of important data offline and test restoring them. If data is locked or destroyed, just restore it.',
  },
};

export const DEFENSE_KEYS = Object.keys(DEFENSES) as DefenseKey[];
