// Turning simulation events into words. The sim only emits structured events; this file makes the
// text. That is what lets Phase 9 swap in a different narrator without touching the rules.
//
// Three kinds of output:
//  - nation thoughts (command channel),
//  - Rex / Dr. Lin commentary (several phrasings for common events) and the lower-third caption, and
//  - highlight lines for the season highlights list.
// Chance rates for commentary use the narration's own random source, never the sim's, so changing
// the words can never change who wins.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { NODES } from '../sim/data/network';
import { TECHNIQUES } from '../sim/data/techniques';
import type { EventOf, SimEvent, Thought } from '../sim/events';
import { chance, pick } from '../sim/rng';
import type { Random } from '../sim/rng';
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

/** A line spoken by one of the two commentators. */
export interface CastLine {
  who: 'rex' | 'lin';
  text: string;
}

export interface NarrationContext {
  /** Narration's own dice (not the sim's). */
  rng: Random;
  /** Who is this nation allied with right now? */
  allyOf(id: NationId): NationId | null;
}

/** The text of the command channel for a `thought` or `doctrineChosen` event, else null. */
export function commandLine(e: SimEvent): { nation: NationId; text: string } | null {
  if (e.type === 'thought') return { nation: e.nation, text: thoughtText(e.thought) };
  if (e.type === 'doctrineChosen') return { nation: e.nation, text: doctrineText(e) };
  return null;
}

/** Rex (play-by-play) and Dr. Lin (security analyst) react to events.
 *  Common events have several phrasings; the narration's own dice choose one, so the sim is never
 *  affected. Dr. Lin teaches (explains the technique or defense); Rex hypes. */
export function commentary(e: SimEvent, c: NarrationContext): CastLine[] {
  const rex = (...options: string[]): CastLine => ({ who: 'rex', text: pick(c.rng, options) });
  const lin = (...options: string[]): CastLine => ({ who: 'lin', text: pick(c.rng, options) });
  switch (e.type) {
    case 'matchStarted':
      if (e.season === 1 && e.match === 1) {
        return [
          rex(
            'Welcome to the Cyber War Arena! Aurora, Ember and Nyx. Three AI nations, zero experience, one network war.',
          ),
          lin(
            'Each nation picks a doctrine every match and learns which attacks and defenses work. With three players, watch for alliances.',
          ),
        ];
      }
      return [];
    case 'honeypotTrap':
      return chance(c.rng, 0.6)
        ? [
            lin(
              `A honeypot! ${name(e.attacker)} attacked a fake server, and ${name(e.defender)} just learned exactly how its ${TECHNIQUES[e.tech].name} works.`,
              `Gotcha. That server was a decoy: nothing real on it, but every move ${name(e.attacker)} made is now study material for ${name(e.defender)}.`,
              `Deception defense in action. ${name(e.attacker)} touched a honeypot, so ${name(e.defender)} now knows ${TECHNIQUES[e.tech].name} inside out.`,
            ),
          ]
        : [];
    case 'ransomRestored':
      return [
        rex(
          `Ransomware DENIED! ${name(e.defender)} just restored from backups!`,
          `${name(e.attacker)} locked the vault, and ${name(e.defender)} simply unlocked it again. Backups to the rescue!`,
          `No ransom for ${name(e.attacker)} today! ${name(e.defender)} had its backups ready!`,
        ),
        lin(
          'This is why backups matter: ransomware only works if you cannot restore.',
          'Offline backups turn a catastrophe into an inconvenience. Ransomware loses its leverage.',
          'Notice the timing: the backup was taken before the attack. A backup made after encryption would be worthless.',
        ),
      ];
    case 'breach': {
      const attacker = name(e.attacker);
      const defender = name(e.defender);
      if (e.tech === 'zeroday') {
        return [
          rex(
            `A ZERO-DAY! Nobody saw that coming, not even ${defender}!`,
            `${attacker} just burned a zero-day! There was no defense for this one!`,
            `Unpatched, unknown, unstoppable: ${attacker} breaks into ${defender} with a ZERO-DAY!`,
          ),
          lin(
            'Zero-days are rare and precious. Once used and spotted, they are patched, so nations save them for big moments.',
            'A zero-day exploits a flaw the vendor does not know about yet, so no patch exists. That is why defenders cannot simply block it.',
            'Attackers hoard zero-days. Using one reveals it, which is why it only appears when everything else has failed.',
          ),
        ];
      }
      if (e.target === 'dc') {
        return [
          rex(
            `THE DOMAIN CONTROLLER! ${attacker} has the keys to ${defender}'s kingdom!`,
            `${attacker} is inside ${defender}'s domain controller! This is getting serious!`,
            `The heart of ${defender}'s network has fallen to ${attacker}!`,
          ),
          lin(
            'With the domain controller, an attacker can sign in as almost anyone. The crown jewels are one step away.',
            'The domain controller decides who is allowed in. Control it and every door opens.',
            'This is why defenders watch their domain controller above everything else: from here, attackers move freely.',
          ),
        ];
      }
      if (e.target === 'db') {
        return [
          rex(
            `${attacker} is in the vault! Exfiltrate or ransomware? Can ${defender} stop it?!`,
            `The crown jewels are exposed! ${attacker} is one move from winning!`,
            `${attacker} stands at the vault door of ${defender}! What happens next?!`,
          ),
        ];
      }
      if (chance(c.rng, 0.3)) {
        const attackerWho = chance(c.rng, 0.5) ? 'rex' : 'lin';
        const tech = TECHNIQUES[e.tech];
        const machine = NODES[e.target].name;
        const text = chance(c.rng, 0.5)
          ? pick(c.rng, [
              `${attacker} lands ${tech.name} on ${defender}'s ${machine}!`,
              `${tech.name} works! ${attacker} is now inside ${defender}'s ${machine}.`,
              `${defender}'s ${machine} falls to ${attacker}'s ${tech.name}!`,
            ])
          : pick(c.rng, [
              `That's ${tech.name}: ${tech.how}.`,
              `What you just saw was ${tech.name}: ${tech.how}.`,
              `${tech.name} in plain words: ${tech.how}.`,
            ]);
        return [{ who: attackerWho, text }];
      }
      return [];
    }
    case 'detected': {
      // Without an ally to warn, Dr. Lin sometimes explains how defenders catch the technique.
      const hasAlly = c.allyOf(e.defender) !== null && e.tech !== 'zeroday';
      return !hasAlly && chance(c.rng, 0.22) ? [lin(TECHNIQUES[e.tech].det)] : [];
    }
    case 'evicted':
      if (e.by === 'detection' && chance(c.rng, 0.4)) {
        const defender = name(e.defender);
        const attacker = name(e.attacker);
        const machine = NODES[e.node].name;
        return [
          e.anchorSaved
            ? rex(
                `${defender} kicked ${attacker} out, but persistence brought them right back!`,
                `${attacker} was thrown out of the ${machine}, but the backdoor keeps them in the game!`,
                `Evicted! And yet ${attacker} planted persistence earlier, so the fight continues!`,
              )
            : rex(
                `${defender} spotted ${attacker} and threw them out of the ${machine}!`,
                `${attacker} loses the ${machine}! ${defender} caught the intruder!`,
                `Out you go! ${defender} just reclaimed its ${machine} from ${attacker}!`,
              ),
        ];
      }
      return [];
    case 'intelShared':
      return chance(c.rng, 0.35)
        ? [
            lin(
              `Threat intel sharing: ${name(e.from)} caught ${TECHNIQUES[e.tech].name} and warned its ally ${name(e.to)}, who hardened too.`,
              `Allies talk to each other: ${name(e.from)} shared what it saw of ${TECHNIQUES[e.tech].name}, so ${name(e.to)} is protected as well.`,
              `One nation's alarm becomes two nations' defense. ${name(e.to)} just got stronger against ${TECHNIQUES[e.tech].name}.`,
            ),
          ]
        : [];
    case 'credentialsRotated':
      return e.evicted > 0 && chance(c.rng, 0.5)
        ? [
            lin(
              'Rotating credentials makes stolen passwords and hashes worthless. It is disruptive, but it works.',
              'A password reset across the whole network: every stolen credential just expired.',
              'Attackers who got in with stolen logins are locked out the moment those logins change.',
            ),
          ]
        : [];
    case 'newVersion':
      return [
        rex(
          `WHAT?! ${name(e.attacker)} just invented ${TECHNIQUES[e.tech].name} v${e.version}!`,
          `A new weapon! ${name(e.attacker)} upgraded ${TECHNIQUES[e.tech].name} to v${e.version}!`,
          `${name(e.attacker)} evolves! ${TECHNIQUES[e.tech].name} v${e.version} is on the battlefield!`,
        ),
      ];
    case 'allianceFormed':
      return [
        lin(
          'An alliance! Allies share threat intelligence: when one catches an attack, the other hardens against it too.',
          'Two nations join forces against the leader. Sharing intelligence makes both harder to hit.',
          'Alliances are fragile in this game: they last only while the leader is a common enemy.',
        ),
      ];
    case 'betrayal':
      return [
        rex(
          `BETRAYAL! ${name(e.betrayer)} just stabbed ${name(e.victim)} in the back!`,
          `Trust is a vulnerability! ${name(e.betrayer)} turns on its ally ${name(e.victim)}!`,
          `${name(e.victim)} never saw it coming: ${name(e.betrayer)} breaks the alliance with an attack!`,
        ),
        lin(
          'An insider threat: a trusted partner who knows your defenses. One of the hardest attacks to stop.',
          'This is the insider threat. Someone you trusted already knows where you are weak.',
          'Zero trust exists for a reason: being on the inside of the alliance is not the same as being safe.',
        ),
      ];
    case 'matchWon':
      return [
        rex(
          `IT'S OVER! ${name(e.winner)} takes ${name(e.loser)}'s crown jewels!`,
          `${name(e.winner)} WINS! ${name(e.loser)}'s crown jewels are gone!`,
          `And that's the match! ${name(e.winner)} beats ${name(e.loser)}!`,
        ),
        lin(
          `Watch the kill chain replay: ${e.steps.length} steps. ${name(e.loser)} could have stopped everything at step one.`,
          `The replay shows the whole path: ${e.steps.length} steps. Breaking any one of them would have saved ${name(e.loser)}.`,
          `${e.steps.length} steps from first click to crown jewels. This is what a kill chain looks like.`,
        ),
      ];
    case 'predictionResolved':
      return e.correct
        ? [
            rex(
              `And you called it! Your prediction streak is ${e.streak}.`,
              `Nailed it! That's ${e.streak} correct in a row.`,
              `You saw it coming! Streak: ${e.streak}.`,
            ),
          ]
        : [
            rex(
              `Not this time! You picked ${name(e.pick)}, but ${name(e.winner)} took it.`,
              `So close! ${name(e.winner)} won, not ${name(e.pick)}. Your streak resets.`,
              `${name(e.winner)} upset your pick of ${name(e.pick)}! Try again next match.`,
            ),
          ];
    case 'seasonWon':
      return [
        rex(
          `${name(e.champion)} are your Season ${e.season} champions!`,
          `Season ${e.season} belongs to ${name(e.champion)}! What a run!`,
          `The trophy goes to ${name(e.champion)}! Season ${e.season} is in the books!`,
        ),
        lin(
          'Next season they all keep what they learned. Veterans fight smarter, and the arms race gets fiercer.',
          'Nothing is forgotten between seasons: every defense and every weapon carries over.',
          'Notice how the champion won: learning from each attack matters more than any single lucky breach.',
        ),
      ];
    default:
      return [];
  }
}

/** The lower-third caption: a colored tag and one sentence about the latest notable event. */
export interface Caption {
  tag: string;
  color: string;
  text: string;
}

export function caption(e: SimEvent, showMitre = true): Caption | null {
  const color = (id: NationId): string => nationDef(id).color;
  const pct = (v: number): number => Math.round(v * 100);
  switch (e.type) {
    case 'honeypotTrap':
      return {
        tag: 'Honeypot',
        color: color(e.defender),
        text: `${name(e.attacker)}'s ${TECHNIQUES[e.tech].name} hit ${name(e.defender)}'s decoy server. ${name(e.defender)} studied the attack and hardened against it.`,
      };
    case 'ransomRestored':
      return {
        tag: 'Backups',
        color: color(e.defender),
        text: `${name(e.attacker)} encrypted ${name(e.defender)}'s crown jewels, but ${name(e.defender)} restored everything from backups.`,
      };
    case 'evasion':
      return {
        tag: 'Evasion',
        color: color(e.attacker),
        text: `${name(e.attacker)} used Defense evasion inside ${name(e.defender)}: ${TECHNIQUES.evade.how}. ${name(e.defender)}'s defense against ${TECHNIQUES[e.blinded].name} dropped to ${pct(e.level)}%.`,
      };
    case 'persistence':
      return {
        tag: 'Persistence',
        color: color(e.attacker),
        text: `${name(e.attacker)} planted persistence on ${name(e.defender)}'s ${NODES[e.node].name}: ${TECHNIQUES.persist.how}.`,
      };
    case 'breach': {
      const t = TECHNIQUES[e.tech];
      const version = e.version > 1 ? ` v${e.version}` : '';
      return {
        tag: 'Breach',
        color: color(e.attacker),
        text: `${name(e.attacker)} → ${name(e.defender)}'s ${NODES[e.target].name} · ${t.name}${version} ${showMitre ? ` (MITRE ${t.mitre})` : ''}: ${t.how}.`,
      };
    }
    case 'blocked': {
      const version = e.version > 1 ? ` v${e.version}` : '';
      return {
        tag: 'Blocked',
        color: color(e.defender),
        text: `${name(e.defender)} blocked ${name(e.attacker)}'s ${TECHNIQUES[e.tech].name}${version} on its ${NODES[e.target].name}. Defense against it: ${pct(e.defense)}%.`,
      };
    }
    case 'evicted':
      if (e.by !== 'hunt') return null;
      return {
        tag: 'Threat hunt',
        color: color(e.defender),
        text: e.anchorSaved
          ? `${name(e.defender)} found ${name(e.attacker)}'s persistence on its ${NODES[e.node].name} and removed it.`
          : `${name(e.defender)} hunted down ${name(e.attacker)} on its ${NODES[e.node].name} and threw them out.`,
      };
    case 'segmented':
      return {
        tag: 'Segmentation',
        color: color(e.nation),
        text: `${name(e.nation)} cut the link between its file server and crown jewels. Attackers must go through the domain controller now.`,
      };
    case 'credentialsRotated':
      return e.evicted > 0
        ? {
            tag: 'Credential reset',
            color: color(e.nation),
            text: `${name(e.nation)} rotated every password. Stolen credentials stopped working, and attackers lost ${e.evicted} machine${e.evicted > 1 ? 's' : ''}.`,
          }
        : null;
    case 'matchWon':
      return {
        tag: 'Match over',
        color: color(e.winner),
        text: `${name(e.winner)} won. Kill chain: ${e.steps.map((s) => `${NODES[s.node].name} (${TECHNIQUES[s.tech].name})`).join(' → ')}.`,
      };
    default:
      return null;
  }
}

/** One line for the season highlights list (the UI adds the "S1 M2 · " prefix), or null. */
export function highlight(e: SimEvent): { text: string; color: string } | null {
  const color = (id: NationId): string => nationDef(id).color;
  switch (e.type) {
    case 'ransomRestored':
      return { text: `${name(e.defender)} beat ransomware with backups`, color: color(e.defender) };
    case 'breach':
      if (e.tech === 'zeroday') {
        return {
          text: `${name(e.attacker)} burned a zero-day on ${name(e.defender)}`,
          color: '#F87171',
        };
      }
      if (e.target === 'dc') {
        return {
          text: `${name(e.attacker)} breached ${name(e.defender)}'s domain controller`,
          color: color(e.attacker),
        };
      }
      return null;
    case 'newVersion':
      return {
        text: `${name(e.attacker)} invented ${TECHNIQUES[e.tech].name} v${e.version}`,
        color: '#C4B5FD',
      };
    case 'allianceFormed':
      return { text: `${name(e.a)} and ${name(e.b)} formed an alliance`, color: '#E8EDF2' };
    case 'betrayal':
      return { text: `${name(e.betrayer)} betrayed ${name(e.victim)}`, color: color(e.betrayer) };
    case 'matchWon':
      return {
        text: `${name(e.winner)} ${e.how === 'ransom' ? 'held' : 'stole'} ${name(e.loser)}'s crown jewels${e.how === 'ransom' ? ' for ransom' : ''}`,
        color: color(e.winner),
      };
    default:
      return null;
  }
}
