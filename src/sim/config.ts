// Every tunable number in the simulation lives here, with a comment on each.
// All values come from the tuned prototype / BUILD_PROMPT B6 unless a note says otherwise.

import type { AttackTechKey, DoctrineKey, NationId } from './types';

export interface NationDef {
  id: NationId;
  name: string;
  color: string;
  /** Angle (degrees) around the internet hub in the desktop layout. */
  angle: number;
  /** Letter badge, so nations are not told apart by color alone. */
  letter: string;
}

export const NATIONS: NationDef[] = [
  { id: 'aurora', name: 'Aurora', color: '#22D3EE', angle: -90, letter: 'A' },
  { id: 'ember', name: 'Ember', color: '#FB923C', angle: 25, letter: 'E' },
  { id: 'nyx', name: 'Nyx', color: '#A78BFA', angle: 155, letter: 'N' },
];

export const NATION_IDS: NationId[] = NATIONS.map((n) => n.id);

export function nationDef(id: NationId): NationDef {
  return NATIONS.find((n) => n.id === id) as NationDef;
}

export const CONFIG = {
  // ---- Time -------------------------------------------------------------------------------
  /** Sim seconds per step. The sim always advances in steps of exactly this size. */
  fixedDt: 1 / 60,
  /** Matches per season. */
  seasonLength: 7,
  /** Seconds the winning board stays up (kill chain replay) before the next match. */
  intermissionSeconds: 6.5,
  /** Seconds the season champion screen is shown. */
  championSeconds: 4.5,
  /** Viewers may pick a winner during the first N seconds of a match. */
  predictionWindow: 12,

  // ---- Starting values for each nation ----------------------------------------------------
  nation: {
    /** Starting attack preference for every technique... */
    startWeight: 1,
    /** ...except these. */
    startWeightOverrides: { supply: 0.5, ransom: 0.8 } as Partial<Record<AttackTechKey, number>>,
    /** Starting defense level against every technique. */
    startDefense: 0.05,
    /** Starting belief about how well a rival defends each technique. */
    startBelief: 0.15,
    /** Starting weight of each defense action and each doctrine. */
    startDefenseWeight: 1,
    startDoctrineWeight: 1,
    /** First attack happens after random(0..this) seconds. */
    firstAttackDelayMax: 1,
    /** First defensive action happens after this + random(0..1) seconds. */
    firstDefenseDelayBase: 1,
  },

  // ---- Resolving an attack (B6.6) ---------------------------------------------------------
  resolve: {
    /** Success chance = base * (1 - defenseEffect * defense), capped at successCap. */
    defenseEffect: 0.7,
    successCap: 0.92,
    /** Extra success chance for the 4 focused attacks of a betrayal. */
    betrayalBonus: 0.12,
    /** Detection chance = (detectBase + detectPerDefense * defense) * attacker stealth + hunt * detectHuntFactor. */
    detectBase: 0.08,
    detectPerDefense: 0.45,
    detectHuntFactor: 0.2,
    /** Detection chance of a zero-day (defenses do not matter). */
    zeroDayDetect: 0.1,
    /** Belief update: success multiplies belief by this. */
    beliefOnSuccess: 0.75,
    /** Belief update: failure moves belief this fraction of the way toward 1. */
    beliefOnFailure: 0.25,
    /** Belief update: being caught adds this (max beliefMax). */
    beliefOnCaught: 0.08,
    beliefMax: 0.95,
    /** Attacker weight multipliers. */
    weightOnSuccess: 1.18,
    weightOnFailure: 0.92,
    weightOnCaught: 0.86,
    weightMin: 0.05,
    weightMax: 20,
    /** "Learning by doing": the attacker's own defense against a technique rises on success. */
    learnByDoing: 0.02,
    learnByDoingMax: 0.95,
    /** Defender learns when it catches an attack. */
    caughtDefenseGain: 0.08,
    caughtDefenseMax: 0.9,
    /** Ransomware against a defender with backups. */
    ransomRestoredWeight: 0.6,
    ransomRestoredBelief: 0.95,
    backupWeightGain: 1.3,
    defenseWeightMax: 8,
    /** Defense evasion multiplies the defender's strongest defense by this. */
    evasionFactor: 0.72,
    /** An ally of a defender who caught an attack hardens by this (max allyIntelMax). */
    allyIntelGain: 0.06,
    allyIntelMax: 0.95,
    /** Honeypot: chance an entry attack hits the decoy while it is active. */
    honeypotHitChance: 0.25,
    honeypotBeliefGain: 0.2,
    honeypotDefenseGain: 0.1,
    honeypotDefenseMax: 0.9,
    honeypotAttackerWeight: 0.85,
    honeypotAttackerDelay: 1.2,
    honeypotDefenseWeightGain: 1.25,
    /** New weapon versions: possible once the defense passes the threshold. */
    newVersionThreshold: 0.7,
    newVersionChance: 0.07,
    newVersionDefenseFactor: 0.5,
    newVersionBeliefFactor: 0.5,
    newVersionMinWeight: 1.6,
    /** After every resolve each defense decays by this factor (min defenseFloor). */
    // Prototype/B6.6 value was 0.993; changed to 0.985 in Phase 2 (approved).
    defenseDecay: 0.985,
    defenseFloor: 0.02,
    /** Attack cooldown after resolving: (min + random * span) / doctrine attack speed. */
    cooldownMin: 0.4,
    cooldownSpan: 0.6,
    /** Packet travel time in seconds. */
    travelEntry: 1.2,
    travelOther: 0.85,
    /** Chance to post a "switching tactics" thought when the favorite technique changes. */
    switchTacticsChance: 0.8,
  },

  // ---- The attack planner (B6.7) ----------------------------------------------------------
  planner: {
    /** Target choice: weight = base + held nodes * perHeldNode + leader + hasMyNodes + softness * softnessWeight. */
    targetBase: 0.4,
    targetPerHeldNode: 2,
    targetLeaderBonus: 1.5,
    targetRetaliationBonus: 1.2,
    targetSoftnessWeight: 2,
    /** Value of a lateral move to a node: node value + these bonuses. */
    linkToVaultBonus: 1.5,
    domainControllerBonus: 1,
    /** Value of the final moves. */
    exfilValue: 6,
    ransomValue: 6.4,
    /** Value of an entry move. */
    entryValue: 1.2,
    /** Chance to also consider entry moves when already holding 2+ nodes. */
    entryConsiderChance: 0.3,
    /** Entry moves are always considered while holding fewer than this many nodes. */
    entryAlwaysBelow: 2,
    /** Value of evasion = evadeBase + avgBelief * evadePerBelief. */
    evadeBase: 0.5,
    evadePerBelief: 2,
    /** Value of persistence = persistBase + nodeValue * persistPerValue. */
    persistBase: 0.3,
    persistPerValue: 0.35,
    /** Score = pSuccess * value - riskWeight * pDetect + weightBonus * ln(weight + 0.01). */
    riskWeight: 1.1,
    weightBonus: 0.12,
    /** Chance to pick a random move instead of the best-scoring one (exploration). */
    explorationRate: 0.12,
    /** Softmax temperature: lower = greedier. */
    temperature: 0.3,
    /** Zero-day rule: lateral move on dc/db with success odds below this... */
    zeroDayOddsBelow: 0.3,
    /** ...has this chance to become a zero-day (once per match). */
    zeroDayChance: 0.3,
    /** Chance to post a "Plan: ..." thought. */
    planThoughtChance: 0.14,
    /** Cooldown when there is nothing to do. */
    idleCooldown: 0.5,
  },

  // ---- The defender (B6.9) ----------------------------------------------------------------
  defender: {
    /** Cooldown = (base + random) / doctrine defense speed.
     *  Prototype/B6.9 value was 1.5; changed to 3.5 in Phase 2 (approved) so matches end in 30-50 s. */
    cooldownBase: 3.5,
    /** Threat (sum of node values an enemy holds) at which emergency mode starts. */
    emergencyThreat: 5,
    emergencyRotate: 2.5,
    emergencySegment: 2,
    emergencyBackup: 3,
    emergencyHunt: 1.5,
    /** Calm mode (nobody inside). */
    calmPatch: 1.6,
    calmHoneypot: 1.3,
    /** These doctrines double the weight of threat hunting. NOTE: the prototype doubled it for any
     *  doctrine with a hunt bonus (Fortress too). B6.9 says "Hunter doctrine", so this follows B6.9. */
    huntDoublers: ['hunter'] as DoctrineKey[],
    /** Patch: the most-observed techniques gain this; every entry technique gains entryGain. */
    patchTopCount: 2,
    patchTopGain: 0.035,
    patchEntryGain: 0.008,
    patchMax: 0.9,
    patchWeightDecay: 0.98,
    patchWeightMin: 0.3,
    /** Chance to post a hardening thought after patching. */
    patchThoughtChance: 0.3,
    patchThoughtMinObs: 2,
    /** Hunt: success chance = huntBase + doctrine hunt bonus. */
    huntBase: 0.3,
    huntWeightOnSuccess: 1.15,
    huntWeightOnFailure: 0.95,
    huntWeightMin: 0.3,
    huntThoughtChance: 0.4,
    /** Honeypot and segmentation durations (seconds). */
    honeypotSeconds: 8,
    honeypotThoughtChance: 0.5,
    segmentSeconds: 9,
    segmentWeightGain: 1.1,
    /** Rotating credentials is disruptive: the defender's own attack cooldown grows. */
    rotateAttackDelay: 1,
    rotateWeightGain: 1.2,
  },

  // ---- Alliances and betrayal (B6.10) ------------------------------------------------------
  diplomacy: {
    /** Checked once per this many sim seconds. */
    checkInterval: 1,
    /** Chance per check that the two trailing nations ally against the leader. */
    allianceChance: 0.05,
    /** Alliances can only form from this match number on. */
    allianceMinMatch: 2,
    /** Chance per check that an ally betrays the other. */
    betrayalChance: 0.012,
    /** Number of focused attacks after a betrayal. */
    betrayalAttacks: 4,
  },

  // ---- After a match (B6.5, B6.11) --------------------------------------------------------
  aftermath: {
    doctrineWinGain: 1.3,
    doctrineWinMax: 6,
    doctrineLossFactor: 0.8,
    doctrineLossMin: 0.3,
    /** The loser hardens against the first technique of the winning path by this. */
    loserLearning: 0.1,
    loserLearningMax: 0.95,
  },
};

export type Config = typeof CONFIG;
