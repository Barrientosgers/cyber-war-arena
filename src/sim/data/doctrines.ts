// The 4 doctrines (B6.5). A doctrine is a "play style" a nation adopts for one match.

import type { DoctrineKey } from '../types';

export interface Doctrine {
  key: DoctrineKey;
  name: string;
  /** Multiplies how fast the nation attacks (higher = faster). */
  attackSpeed: number;
  /** Multiplies how fast the nation defends (higher = faster). */
  defenseSpeed: number;
  /** Multiplies the chance the defender notices this nation's attacks (lower = stealthier). */
  stealth: number;
  /** Bonus to threat-hunt success and to catching the enemy's attacks. */
  hunt: number;
  motto: string;
}

export const DOCTRINES: Record<DoctrineKey, Doctrine> = {
  blitz: {
    key: 'blitz',
    name: 'Blitz',
    attackSpeed: 1.45,
    defenseSpeed: 0.7,
    stealth: 1.0,
    hunt: 0,
    motto: 'Hit fast, hit everywhere. Speed beats defense.',
  },
  stealth: {
    key: 'stealth',
    name: 'Stealth',
    attackSpeed: 0.85,
    defenseSpeed: 1.0,
    stealth: 0.55,
    hunt: 0,
    motto: 'Move quietly. If they never see us, they never stop us.',
  },
  fortress: {
    key: 'fortress',
    name: 'Fortress',
    attackSpeed: 0.8,
    defenseSpeed: 1.7,
    stealth: 1.0,
    hunt: 0.05,
    motto: 'Defense first. Let them break themselves on our walls.',
  },
  hunter: {
    key: 'hunter',
    name: 'Hunter',
    attackSpeed: 1.0,
    defenseSpeed: 1.25,
    stealth: 1.0,
    hunt: 0.25,
    motto: 'Assume they are already inside. Find them and throw them out.',
  },
};

export const DOCTRINE_KEYS = Object.keys(DOCTRINES) as DoctrineKey[];
