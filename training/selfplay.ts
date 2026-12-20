// Headless self-play: run matches with no drawing and print the events as a readable story.
//
//   npm run selfplay                 one match, seed 1
//   npm run selfplay -- 42           one match with seed 42
//   npm run selfplay -- 42 3         three matches in a row

import { nationDef } from '../src/sim/config';
import { Engine } from '../src/sim/engine';
import type { SimEvent } from '../src/sim/events';
import { NODES } from '../src/sim/data/network';
import { DEFENSES } from '../src/sim/data/defenses';
import { DOCTRINES } from '../src/sim/data/doctrines';
import { TECHNIQUES } from '../src/sim/data/techniques';
import { doctrineText, thoughtText } from '../src/narration/templates';
import type { NationId } from '../src/sim/types';

const n = (id: NationId): string => nationDef(id).name;
const pct = (v: number): string => `${Math.round(v * 100)}%`;

/** A one-line description of an event, or null for events not worth printing. */
export function formatEvent(e: SimEvent): string | null {
  switch (e.type) {
    case 'matchStarted':
      return `=== Season ${e.season} · Match ${e.match} ===`;
    case 'doctrineChosen':
      return `${n(e.nation)} (doctrine ${DOCTRINES[e.doctrine].name}): ${doctrineText(e)}`;
    case 'thought':
      return `${n(e.nation)} thinks: "${thoughtText(e.thought)}"`;
    case 'attackLaunched': {
      const v = e.version > 1 ? ` v${e.version}` : '';
      const where = e.honeypot ? 'decoy server' : NODES[e.target].name;
      const from = e.from ? ` from its ${NODES[e.from].name}` : '';
      return `${n(e.attacker)} launches ${TECHNIQUES[e.tech].name}${v} (${TECHNIQUES[e.tech].mitre}) at ${n(e.defender)}'s ${where}${from}${e.betrayal ? ' [betrayal]' : ''}`;
    }
    case 'breach':
      return `  BREACH: ${n(e.attacker)}'s ${TECHNIQUES[e.tech].name} works, ${n(e.attacker)} now holds ${n(e.defender)}'s ${NODES[e.target].name}`;
    case 'blocked':
      return `  ${n(e.attacker)}'s ${TECHNIQUES[e.tech].name} blocked by ${n(e.defender)} (defense ${pct(e.defense)})`;
    case 'detected':
      return `  DETECTED: ${n(e.defender)} spotted ${n(e.attacker)}'s ${TECHNIQUES[e.tech].name}`;
    case 'evicted':
      return `  ${n(e.defender)} evicts ${n(e.attacker)} from ${NODES[e.node].name} (${e.by})${e.anchorSaved ? ' - persistence saved them once' : ''}`;
    case 'honeypotTrap':
      return `  TRAPPED: ${n(e.attacker)} hit ${n(e.defender)}'s decoy`;
    case 'honeypotDeployed':
      return `${n(e.nation)}: ${DEFENSES.honeypot.name}`;
    case 'ransomRestored':
      return `  RESTORED: ${n(e.defender)} beat ransomware with backups`;
    case 'evasion':
      return `  BLINDED: ${n(e.defender)}'s defense vs ${TECHNIQUES[e.blinded].name} drops to ${pct(e.level)}`;
    case 'persistence':
      return `  ANCHORED: ${n(e.attacker)} planted persistence on ${NODES[e.node].name}`;
    case 'huntStarted':
      return `${n(e.nation)} hunts for ${n(e.target)} in its ${NODES[e.node].name}`;
    case 'segmented':
      return `${n(e.nation)} segments its network`;
    case 'credentialsRotated':
      return `${n(e.nation)} rotates credentials (${e.evicted} footholds lost by attackers)`;
    case 'backupTaken':
      return `${n(e.nation)} takes backups`;
    case 'zeroDay':
      return `  ZERO-DAY used by ${n(e.attacker)} on ${n(e.defender)}`;
    case 'newVersion':
      return `  NEW WEAPON: ${n(e.attacker)} invents ${TECHNIQUES[e.tech].name} v${e.version}`;
    case 'allianceFormed':
      return `ALLIANCE: ${n(e.a)} + ${n(e.b)} against ${n(e.leader)}`;
    case 'allianceEnded':
      return `Alliance of ${n(e.a)} and ${n(e.b)} ends`;
    case 'betrayal':
      return `BETRAYAL: ${n(e.betrayer)} turns on ${n(e.victim)}`;
    case 'intelShared':
      return `  intel shared: ${n(e.from)} warns ${n(e.to)} about ${TECHNIQUES[e.tech].name}`;
    case 'matchWon': {
      const chain = e.steps.map((s) => `${NODES[s.node].name} (${TECHNIQUES[s.tech].name})`);
      return `*** ${n(e.winner).toUpperCase()} WINS by ${e.how === 'ransom' ? 'ransomware' : 'exfiltration'} against ${n(e.loser)}. Kill chain: ${chain.join(' -> ')}`;
    }
    case 'predictionResolved':
      return `Prediction ${e.correct ? 'correct' : 'wrong'} (streak ${e.streak})`;
    case 'seasonWon':
      return `##### SEASON CHAMPION: ${n(e.champion)} with ${e.wins} wins #####`;
    case 'attackResolved':
      return null;
  }
}

function main(): void {
  const seed = Number(process.argv[2] ?? 1);
  const matches = Number(process.argv[3] ?? 1);
  const engine = new Engine({ seed });
  engine.bus.onAny((e) => {
    const line = formatEvent(e);
    if (line) console.log(`[${e.time.toFixed(1).padStart(5)}s] ${line}`);
  });
  console.log(`Self-play, seed ${seed}`);
  engine.begin();
  for (let i = 0; i < matches; i++) {
    if (!engine.runMatch(180)) {
      console.log('Match did not finish within 180 s of sim time!');
      break;
    }
    engine.skipToNextMatch();
  }
}

// Only run when executed directly (not when imported by tests).
if (process.argv[1]?.endsWith('selfplay.ts')) main();
