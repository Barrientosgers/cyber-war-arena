// Turning simulation events into words. The sim only emits structured events; this file makes the
// text. That is what lets Phase 9 swap in a different narrator without touching the rules.
//
// Phase 1 only needs the nations' own "thoughts" (command channel). Rex and Dr. Lin's commentary
// templates are added in Phase 5.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { NODES } from '../sim/data/network';
import { TECHNIQUES } from '../sim/data/techniques';
import type { EventOf } from '../sim/events';
import type { Thought } from '../sim/events';
import type { NationId } from '../sim/types';

const name = (id: NationId): string => nationDef(id).name;
const percent = (value: number): number => Math.round(value * 100);

/** The sentence a nation "thinks" for a given thought. */
export function thoughtText(thought: Thought): string {
  switch (thought.kind) {
    case 'zeroDayDecision':
      return `${name(thought.enemy)}'s ${NODES[thought.node].name} is too well defended (${percent(thought.odds)}% odds). Spending our zero-day.`;
    case 'plan':
      return `Plan: ${TECHNIQUES[thought.tech].name} on ${name(thought.enemy)}'s ${NODES[thought.node].name}. We estimate ${percent(thought.odds)}% success and ${percent(thought.risk)}% risk of being seen.`;
    case 'switchTactics':
      return `${TECHNIQUES[thought.from].name} keeps getting caught. Switching to ${TECHNIQUES[thought.to].name}.`;
    case 'newWeapon':
      return `${name(thought.enemy)} learned to stop ${TECHNIQUES[thought.tech].name}. Deploying v${thought.version}, built to slip past their filters.`;
    case 'hardening':
      return `We keep seeing ${TECHNIQUES[thought.tech].name}. Predicting more of it, so we are hardening there first.`;
    case 'huntFound':
      return thought.persistenceRemoved
        ? `Found ${name(thought.attacker)}'s hidden scheduled task. They won't come back that way.`
        : `Caught ${name(thought.attacker)} hiding in our ${NODES[thought.node].name}. Removed.`;
    case 'honeypotPlan':
      return 'Deploying a decoy server. Anyone who touches it shows us their tools.';
    case 'segmentPlan':
      return 'They reached our file server. Cutting it off from the crown jewels.';
    case 'backupPlan':
      return 'Attackers are deep inside. Taking offline backups of the crown jewels, just in case.';
    case 'proposeAlliance':
      return `${name(thought.leader)} is too strong alone. ${name(thought.partner)}, we share threat intel and stop attacking each other.`;
    case 'acceptAlliance':
      return 'Agreed. For now.';
    case 'betray':
      return `${name(thought.victim)} shared its defenses with us. Time to use that knowledge.`;
    case 'betrayed':
      return `${name(thought.betrayer)} betrayed us! Rotate every credential we ever shared.`;
    case 'lostMatch':
      return `We fell to ${TECHNIQUES[thought.tech].name}. Hardening our ${NODES[thought.node].name} before next match.`;
    case 'allianceOver':
      return 'The threat is gone. Every nation for itself again.';
  }
}

/** The line shown in the command channel for the start-of-match doctrine choice. */
export function doctrineText(event: EventOf<'doctrineChosen'>): string {
  const doctrine = DOCTRINES[event.doctrine];
  return `Doctrine for match ${event.match}: ${doctrine.name}. ${doctrine.motto}`;
}
