// Balance report: play many full seasons headless and check the B10.2 balance rules.
//
//   npm run balance                 301 matches (43 seasons) starting at base seed 1000
//   npm run balance -- 2000 20      base seed 2000, 20 seasons
//
// Each season starts from brand-new Rookie agents (no learning carried in), with its own seed,
// so the numbers are reproducible: the same arguments always print the same table.

import { allVeterans } from '../src/sim/agents';
import type { AgentSetup } from '../src/sim/agents';
import { loadModelFromDisk } from './evaluate';
import { nationDef, NATION_IDS } from '../src/sim/config';
import { DOCTRINE_KEYS, DOCTRINES } from '../src/sim/data/doctrines';
import type { Config } from '../src/sim/config';
import { Engine } from '../src/sim/engine';
import type { DoctrineKey, NationId } from '../src/sim/types';

export interface BalanceOptions {
  baseSeed: number;
  seasons: number;
  /** A match longer than this many sim seconds is flagged. */
  flagSeconds: number;
  /** Give up on a match after this many sim seconds (so a stuck match cannot hang the run). */
  abortSeconds: number;
  /** Optional config to test (defaults to the real CONFIG). */
  config?: Config;
  /** Optional Veteran setup (default: everyone is a Rookie). */
  agents?: AgentSetup;
}

export interface BalanceStats {
  seasons: number;
  matches: number;
  lengths: number[];
  stuckMatches: number;
  winsByNation: Record<NationId, number>;
  /** Times each doctrine was used by a nation in a match, and how often that nation won. */
  doctrineUses: Record<DoctrineKey, number>;
  doctrineWins: Record<DoctrineKey, number>;
  winsByHow: { exfil: number; ransom: number };
  /** Match lengths grouped by match number within the season (index 0 = match 1). */
  lengthsByMatch: number[][];
  seasonsWithAlliance: number;
  alliances: number;
  betrayals: number;
}

export interface Check {
  name: string;
  rule: string;
  value: string;
  pass: boolean;
}

function zeroRecord<K extends string>(keys: readonly K[]): Record<K, number> {
  const record = {} as Record<K, number>;
  for (const key of keys) record[key] = 0;
  return record;
}

export function runBalance(options: BalanceOptions): BalanceStats {
  const stats: BalanceStats = {
    seasons: options.seasons,
    matches: 0,
    lengths: [],
    stuckMatches: 0,
    winsByNation: zeroRecord(NATION_IDS),
    doctrineUses: zeroRecord(DOCTRINE_KEYS),
    doctrineWins: zeroRecord(DOCTRINE_KEYS),
    winsByHow: { exfil: 0, ransom: 0 },
    lengthsByMatch: Array.from({ length: 7 }, () => []),
    seasonsWithAlliance: 0,
    alliances: 0,
    betrayals: 0,
  };

  for (let s = 0; s < options.seasons; s++) {
    const engine = new Engine({
      seed: options.baseSeed + s,
      config: options.config,
      agents: options.agents,
    });
    let alliedThisSeason = false;
    engine.bus.on('allianceFormed', () => {
      alliedThisSeason = true;
      stats.alliances += 1;
    });
    engine.bus.on('betrayal', () => (stats.betrayals += 1));
    engine.bus.on('matchWon', (e) => {
      stats.matches += 1;
      stats.lengths.push(e.time);
      stats.lengthsByMatch[e.match - 1]?.push(e.time);
      stats.winsByNation[e.winner] += 1;
      stats.winsByHow[e.how] += 1;
      stats.doctrineWins[e.doctrine] += 1;
    });
    engine.bus.on('matchStarted', () => {
      for (const nation of engine.state.nations) stats.doctrineUses[nation.doc] += 1;
    });

    engine.begin();
    for (let m = 0; m < engine.cfg.seasonLength; m++) {
      if (!engine.runMatch(options.abortSeconds)) {
        stats.stuckMatches += 1;
        stats.lengths.push(options.abortSeconds);
        break;
      }
      engine.skipToNextMatch();
    }
    if (alliedThisSeason) stats.seasonsWithAlliance += 1;
  }
  return stats;
}

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] as number;
}

/** The B10.2 balance rules, evaluated on the collected stats. */
export function evaluate(stats: BalanceStats, flagSeconds = 180): Check[] {
  const checks: Check[] = [];
  const avg = mean(stats.lengths);
  const longest = Math.max(...stats.lengths);
  checks.push({
    name: 'Average match length',
    rule: '30 to 50 s',
    value: `${avg.toFixed(1)} s`,
    pass: avg >= 30 && avg <= 50,
  });
  const tooLong = stats.lengths.filter((l) => l > flagSeconds).length;
  checks.push({
    name: `No match over ${flagSeconds} s`,
    rule: '0 matches',
    value: `${tooLong} matches (longest ${longest.toFixed(0)} s)`,
    pass: tooLong === 0,
  });

  const total = stats.matches;
  const topShare = Math.max(...NATION_IDS.map((id) => stats.winsByNation[id])) / total;
  checks.push({
    name: 'No nation wins too often',
    rule: '<= 45% each',
    value: `highest ${(topShare * 100).toFixed(1)}%`,
    pass: topShare <= 0.45,
  });

  const rates = DOCTRINE_KEYS.map((k) => ({
    key: k,
    rate: stats.doctrineUses[k] === 0 ? 0 : stats.doctrineWins[k] / stats.doctrineUses[k],
  }));
  const worst = rates.reduce((a, b) => (a.rate <= b.rate ? a : b));
  checks.push({
    name: 'Every doctrine wins enough',
    rule: '>= 12% of the matches it is used in',
    value: `lowest ${DOCTRINES[worst.key].name} ${(worst.rate * 100).toFixed(1)}%`,
    pass: worst.rate >= 0.12,
  });

  checks.push({
    name: 'Both win types happen',
    rule: 'exfil and ransomware > 0',
    value: `exfil ${stats.winsByHow.exfil}, ransomware ${stats.winsByHow.ransom}`,
    pass: stats.winsByHow.exfil > 0 && stats.winsByHow.ransom > 0,
  });

  const allianceShare = stats.seasonsWithAlliance / stats.seasons;
  checks.push({
    name: 'Alliances form',
    rule: '>= 20% of seasons',
    value: `${(allianceShare * 100).toFixed(1)}% (${stats.seasonsWithAlliance}/${stats.seasons})`,
    pass: allianceShare >= 0.2,
  });
  return checks;
}

export function printReport(stats: BalanceStats, checks: Check[]): void {
  const sorted = [...stats.lengths].sort((a, b) => a - b);
  const pad = (s: string, n: number): string => s.padEnd(n);
  const padL = (s: string, n: number): string => s.padStart(n);

  console.log(
    `\nBalance report: ${stats.matches} matches in ${stats.seasons} seasons (Rookie agents)\n`,
  );

  console.log('Match length (sim seconds)');
  console.log(
    `  mean ${mean(stats.lengths).toFixed(1)} | median ${percentile(sorted, 0.5).toFixed(1)} | p10 ${percentile(sorted, 0.1).toFixed(1)} | p90 ${percentile(sorted, 0.9).toFixed(1)} | max ${(sorted.at(-1) ?? 0).toFixed(1)}`,
  );
  if (stats.stuckMatches > 0)
    console.log(`  ${stats.stuckMatches} match(es) did not finish and were aborted`);

  console.log(
    '  mean by match number: ' +
      stats.lengthsByMatch
        .map((l, i) => `${i + 1}:${l.length ? mean(l).toFixed(0) : '-'}`)
        .join('  '),
  );

  console.log('\nWins by nation');
  for (const id of NATION_IDS) {
    const w = stats.winsByNation[id];
    console.log(
      `  ${pad(nationDef(id).name, 8)} ${padL(String(w), 4)}  ${((w / stats.matches) * 100).toFixed(1)}%`,
    );
  }

  console.log('\nWins by doctrine (wins / times used)');
  for (const k of DOCTRINE_KEYS) {
    const uses = stats.doctrineUses[k];
    const wins = stats.doctrineWins[k];
    console.log(
      `  ${pad(DOCTRINES[k].name, 9)} ${padL(String(wins), 4)} / ${padL(String(uses), 4)}  ${uses ? ((wins / uses) * 100).toFixed(1) : '0.0'}%`,
    );
  }

  console.log(
    `\nWin types: exfiltration ${stats.winsByHow.exfil}, ransomware ${stats.winsByHow.ransom}`,
  );
  console.log(`Diplomacy: ${stats.alliances} alliances formed, ${stats.betrayals} betrayals`);

  console.log('\nChecks');
  for (const c of checks) {
    console.log(`  ${c.pass ? 'PASS' : 'FAIL'}  ${pad(c.name, 30)} ${pad(c.rule, 38)} ${c.value}`);
  }
  const failed = checks.filter((c) => !c.pass).length;
  console.log(failed === 0 ? '\nAll balance checks pass.' : `\n${failed} check(s) FAILED.`);
}

function main(): void {
  const baseSeed = Number(process.argv[2] ?? 1000);
  const seasons = Number(process.argv[3] ?? 43);
  // `npm run balance -- 1000 43 veteran` checks the game with all three nations as Veterans.
  const veteran = process.argv[4] === 'veteran';
  const agents = veteran ? allVeterans(loadModelFromDisk()) : undefined;
  if (veteran) console.log('All three nations are Veterans (public/models/veteran-agents.json).\n');
  const stats = runBalance({ baseSeed, seasons, flagSeconds: 180, abortSeconds: 1000, agents });
  const checks = evaluate(stats);
  printReport(stats, checks);
  process.exitCode = checks.every((c) => c.pass) ? 0 : 1;
}

if (process.argv[1]?.endsWith('balance-report.ts')) main();
