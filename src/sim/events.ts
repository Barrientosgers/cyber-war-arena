// The typed event bus: how the simulation talks to everything else (drawing, commentary, sound,
// reports). The sim never calls those parts; it only emits events, and they listen.
//
// Mentor note: this is the "observer" pattern. It keeps src/sim free of DOM and canvas code,
// so the same simulation runs in a browser, in Node tests and in training scripts.

import type { AttackTechKey, DoctrineKey, KillStep, NationId, NodeId, TechKey } from './types';

/** What a nation "thinks" (shown in the command channel). Text is made by narration templates. */
export type Thought =
  | { kind: 'zeroDayDecision'; enemy: NationId; node: NodeId; odds: number }
  | { kind: 'plan'; tech: TechKey; enemy: NationId; node: NodeId; odds: number; risk: number }
  | { kind: 'switchTactics'; from: AttackTechKey; to: AttackTechKey }
  | { kind: 'newWeapon'; tech: TechKey; version: number; enemy: NationId }
  | { kind: 'hardening'; tech: TechKey }
  | { kind: 'huntFound'; attacker: NationId; node: NodeId; persistenceRemoved: boolean }
  | { kind: 'honeypotPlan' }
  | { kind: 'segmentPlan' }
  | { kind: 'backupPlan' }
  | { kind: 'proposeAlliance'; leader: NationId; partner: NationId }
  | { kind: 'acceptAlliance' }
  | { kind: 'betray'; victim: NationId }
  | { kind: 'betrayed'; betrayer: NationId }
  | { kind: 'lostMatch'; tech: TechKey; node: NodeId }
  | { kind: 'allianceOver' };

/** Payload of each event type (the bus adds season, match and time). */
export interface EventMap {
  matchStarted: Record<string, never>;
  doctrineChosen: { nation: NationId; doctrine: DoctrineKey };
  thought: { nation: NationId; thought: Thought };
  attackLaunched: {
    attacker: NationId;
    defender: NationId;
    tech: TechKey;
    target: NodeId;
    from: NodeId | null;
    honeypot: boolean;
    duration: number;
    version: number;
    betrayal: boolean;
  };
  /** Emitted for every resolved attack (the raw numbers; handy for stats). */
  attackResolved: {
    attacker: NationId;
    defender: NationId;
    tech: TechKey;
    target: NodeId;
    success: boolean;
    caught: boolean;
    honeypot: boolean;
    defense: number;
  };
  breach: {
    attacker: NationId;
    defender: NationId;
    tech: TechKey;
    target: NodeId;
    version: number;
  };
  blocked: {
    attacker: NationId;
    defender: NationId;
    tech: TechKey;
    target: NodeId;
    version: number;
    defense: number;
  };
  detected: { attacker: NationId; defender: NationId; tech: TechKey; target: NodeId };
  evicted: {
    attacker: NationId;
    defender: NationId;
    node: NodeId;
    by: 'detection' | 'hunt' | 'rotate';
    /** True when a persistence anchor was used up instead of losing the machine. */
    anchorSaved: boolean;
  };
  honeypotDeployed: { nation: NationId };
  honeypotTrap: { attacker: NationId; defender: NationId; tech: TechKey };
  ransomRestored: { attacker: NationId; defender: NationId };
  evasion: {
    attacker: NationId;
    defender: NationId;
    target: NodeId;
    blinded: TechKey;
    level: number;
  };
  persistence: { attacker: NationId; defender: NationId; node: NodeId };
  huntStarted: { nation: NationId; target: NationId; node: NodeId };
  segmented: { nation: NationId };
  credentialsRotated: { nation: NationId; evicted: number };
  backupTaken: { nation: NationId };
  zeroDay: { attacker: NationId; defender: NationId; target: NodeId };
  newVersion: { attacker: NationId; defender: NationId; tech: TechKey; version: number };
  allianceFormed: { a: NationId; b: NationId; leader: NationId };
  allianceEnded: { a: NationId; b: NationId };
  betrayal: { betrayer: NationId; victim: NationId };
  intelShared: { from: NationId; to: NationId; tech: TechKey };
  matchWon: {
    winner: NationId;
    loser: NationId;
    how: 'exfil' | 'ransom';
    doctrine: DoctrineKey;
    steps: KillStep[];
  };
  predictionResolved: { pick: NationId; winner: NationId; correct: boolean; streak: number };
  seasonWon: { champion: NationId; wins: number; doctrine: DoctrineKey };
}

export type EventType = keyof EventMap;

interface BaseEvent {
  season: number;
  match: number;
  /** Seconds since the match started. */
  time: number;
}

export type SimEvent = {
  [K in EventType]: { type: K } & BaseEvent & EventMap[K];
}[EventType];

export type EventOf<K extends EventType> = Extract<SimEvent, { type: K }>;

type Listener = (event: SimEvent) => void;

export class EventBus {
  private anyListeners: Listener[] = [];
  private typedListeners = new Map<EventType, Listener[]>();

  /** `stamp` supplies season, match and time for each event. */
  constructor(private readonly stamp: () => BaseEvent) {}

  /** Listen to one event type. Returns a function that removes the listener. */
  on<K extends EventType>(type: K, listener: (event: EventOf<K>) => void): () => void {
    const list = this.typedListeners.get(type) ?? [];
    list.push(listener as Listener);
    this.typedListeners.set(type, list);
    return () => {
      this.typedListeners.set(
        type,
        (this.typedListeners.get(type) ?? []).filter((l) => l !== listener),
      );
    };
  }

  /** Listen to every event. */
  onAny(listener: Listener): () => void {
    this.anyListeners.push(listener);
    return () => {
      this.anyListeners = this.anyListeners.filter((l) => l !== listener);
    };
  }

  emit<K extends EventType>(type: K, data: EventMap[K]): void {
    const event = { type, ...this.stamp(), ...data } as SimEvent;
    for (const listener of this.typedListeners.get(type) ?? []) listener(event);
    for (const listener of this.anyListeners) listener(event);
  }
}
