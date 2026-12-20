// After-action reports: a summary of one match, built from the simulation events.
//
// Three parts:
//  - MatchRecorder listens to the event bus during a match and, when someone wins, produces a
//    MatchReport (plain data).
//  - reportToMarkdown() turns a report into a Markdown file for the "Export report" button.
//  - ReportDialog shows a report in an accessible modal <dialog>.
//
// The recorder and the Markdown writer are pure (no page needed), so they are unit tested.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { NODES } from '../sim/data/network';
import { TECHNIQUES } from '../sim/data/techniques';
import type { Engine } from '../sim/engine';
import type { SimEvent } from '../sim/events';
import type { DoctrineKey, KillStep, NationId, TechKey } from '../sim/types';
import { esc } from './dom';

export interface TechRow {
  tech: TechKey;
  attempts: number;
  successes: number;
  detections: number;
}

export interface DefenseMove {
  /** What the defender did. */
  action: string;
  /** What came of it. */
  result: string;
  /** True when it clearly helped. */
  worked: boolean;
}

export interface MatchReport {
  /** Unique within this page visit, so the UI can refer to a report. */
  id: number;
  season: number;
  match: number;
  winner: NationId;
  loser: NationId;
  how: 'exfil' | 'ransom';
  /** Match length in simulated seconds. */
  duration: number;
  doctrines: Record<NationId, DoctrineKey>;
  steps: KillStep[];
  techniques: TechRow[];
  defense: DefenseMove[];
  lessons: string[];
}

const NATION_IDS: NationId[] = ['aurora', 'ember', 'nyx'];

/** One nation's defensive counters for the match in progress. */
interface DefenseTally {
  honeypotsDeployed: number;
  trapped: number;
  hunts: number;
  huntEvictions: number;
  detectionEvictions: number;
  segments: number;
  rotations: number;
  rotatedOut: number;
  backups: number;
  ransomRestored: number;
  detected: number;
  blocked: number;
}

/** Running counters for the match in progress. */
interface Tally {
  doctrines: Partial<Record<NationId, DoctrineKey>>;
  /** Every attack in the match, whoever made it. */
  tech: Map<TechKey, TechRow>;
  defense: Record<NationId, DefenseTally>;
}

function emptyDefense(): DefenseTally {
  return {
    honeypotsDeployed: 0,
    trapped: 0,
    hunts: 0,
    huntEvictions: 0,
    detectionEvictions: 0,
    segments: 0,
    rotations: 0,
    rotatedOut: 0,
    backups: 0,
    ransomRestored: 0,
    detected: 0,
    blocked: 0,
  };
}

function emptyTally(): Tally {
  return {
    doctrines: {},
    tech: new Map(),
    defense: { aurora: emptyDefense(), ember: emptyDefense(), nyx: emptyDefense() },
  };
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The defender's key moves, with what each one achieved. Only moves that happened are listed. */
function defenseMoves(t: DefenseTally, steps: KillStep[], how: 'exfil' | 'ransom'): DefenseMove[] {
  const moves: DefenseMove[] = [];
  if (t.honeypotsDeployed > 0) {
    moves.push({
      action: `Deployed ${plural(t.honeypotsDeployed, 'honeypot decoy', 'honeypot decoys')}`,
      result:
        t.trapped > 0
          ? `Trapped ${plural(t.trapped, 'attack')} and learned from them`
          : 'Nobody touched it this match',
      worked: t.trapped > 0,
    });
  }
  if (t.hunts > 0) {
    moves.push({
      action: `Started ${plural(t.hunts, 'threat hunt')}`,
      result:
        t.huntEvictions > 0
          ? `Threw ${plural(t.huntEvictions, 'intruder')} out`
          : 'Found nobody in time',
      worked: t.huntEvictions > 0,
    });
  }
  if (t.rotations > 0) {
    moves.push({
      action: `Rotated credentials ${plural(t.rotations, 'time')}`,
      result:
        t.rotatedOut > 0
          ? `Removed ${plural(t.rotatedOut, 'foothold')} that used stolen logins`
          : 'No stolen logins were in use yet',
      worked: t.rotatedOut > 0,
    });
  }
  if (t.segments > 0) {
    const detour = steps.some((s) => s.node === 'dc');
    moves.push({
      action: `Cut the file server off from the crown jewels (${plural(t.segments, 'time')})`,
      result: detour
        ? 'Attackers had to detour through the domain controller'
        : 'The attackers found another way in',
      worked: detour,
    });
  }
  if (t.backups > 0) {
    moves.push({
      action: 'Took offline backups of the crown jewels',
      result:
        t.ransomRestored > 0
          ? `Beat ransomware by restoring from backups (${plural(t.ransomRestored, 'time')})`
          : how === 'ransom'
            ? 'Too late: the backup did not stop the ransomware'
            : 'Never needed: the attackers stole the data instead',
      worked: t.ransomRestored > 0,
    });
  }
  if (t.detected > 0 || t.blocked > 0) {
    moves.push({
      action: `Watched the network: ${plural(t.detected, 'attack')} noticed, ${plural(t.blocked, 'attack')} blocked`,
      result:
        t.detectionEvictions > 0
          ? `Evicted ${plural(t.detectionEvictions, 'intruder')} after spotting them`
          : 'Still not enough to stop the final path',
      worked: t.detectionEvictions > 0 || t.blocked > 0,
    });
  }
  return moves;
}

/** Two or three lessons for real defenders, from the techniques that decided the match. */
export function lessonsFor(steps: KillStep[]): string[] {
  const seen = new Set<TechKey>();
  const lessons: string[] = [];
  for (const step of steps) {
    if (seen.has(step.tech) || lessons.length >= 3) continue;
    seen.add(step.tech);
    const tech = TECHNIQUES[step.tech];
    lessons.push(`${tech.name} (${tech.mitre}): ${tech.det}`);
  }
  return lessons;
}

/** Listens to the event bus and turns each finished match into a report. */
export class MatchRecorder {
  private tally = emptyTally();
  private nextId = 1;
  /** Newest first. */
  readonly reports: MatchReport[] = [];
  private listeners: Array<(report: MatchReport) => void> = [];

  constructor(engine: Engine) {
    engine.bus.onAny((event) => this.onEvent(event));
  }

  /** Called with each new report, right after a match ends. */
  onReport(listener: (report: MatchReport) => void): void {
    this.listeners.push(listener);
  }

  get(id: number): MatchReport | undefined {
    return this.reports.find((r) => r.id === id);
  }

  /** Forget all reports (a new game started). */
  reset(): void {
    this.reports.length = 0;
    this.tally = emptyTally();
  }

  private onEvent(e: SimEvent): void {
    const t = this.tally;
    switch (e.type) {
      case 'matchStarted':
        this.tally = emptyTally();
        break;
      case 'doctrineChosen':
        t.doctrines[e.nation] = e.doctrine;
        break;
      case 'attackResolved': {
        const row = t.tech.get(e.tech) ?? {
          tech: e.tech,
          attempts: 0,
          successes: 0,
          detections: 0,
        };
        row.attempts += 1;
        if (e.success) row.successes += 1;
        if (e.caught) row.detections += 1;
        t.tech.set(e.tech, row);
        break;
      }
      case 'honeypotDeployed':
        t.defense[e.nation].honeypotsDeployed += 1;
        break;
      case 'honeypotTrap':
        t.defense[e.defender].trapped += 1;
        break;
      case 'huntStarted':
        t.defense[e.nation].hunts += 1;
        break;
      case 'evicted':
        if (e.by === 'hunt') t.defense[e.defender].huntEvictions += 1;
        else if (e.by === 'detection') t.defense[e.defender].detectionEvictions += 1;
        break;
      case 'segmented':
        t.defense[e.nation].segments += 1;
        break;
      case 'credentialsRotated':
        t.defense[e.nation].rotations += 1;
        t.defense[e.nation].rotatedOut += e.evicted;
        break;
      case 'backupTaken':
        t.defense[e.nation].backups += 1;
        break;
      case 'ransomRestored':
        t.defense[e.defender].ransomRestored += 1;
        break;
      case 'detected':
        t.defense[e.defender].detected += 1;
        break;
      case 'blocked':
        t.defense[e.defender].blocked += 1;
        break;
      case 'matchWon':
        this.finish(e);
        break;
      default:
        break;
    }
  }

  private finish(e: Extract<SimEvent, { type: 'matchWon' }>): void {
    const t = this.tally;
    const doctrines = {} as Record<NationId, DoctrineKey>;
    for (const id of NATION_IDS) doctrines[id] = t.doctrines[id] ?? 'blitz';
    const report: MatchReport = {
      id: this.nextId++,
      season: e.season,
      match: e.match,
      winner: e.winner,
      loser: e.loser,
      how: e.how,
      duration: e.time,
      doctrines,
      steps: e.steps,
      techniques: [...t.tech.values()].sort((a, b) => b.attempts - a.attempts),
      defense: defenseMoves(t.defense[e.loser], e.steps, e.how),
      lessons: lessonsFor(e.steps),
    };
    this.reports.unshift(report);
    this.reports.length = Math.min(this.reports.length, 40);
    for (const listener of this.listeners) listener(report);
  }
}

// ---- Presentation ----------------------------------------------------------------------------

const percent = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–';

export function howText(report: MatchReport): string {
  return report.how === 'ransom' ? 'deployed ransomware' : 'stole the data (exfiltration)';
}

/** The report as Markdown, for the "Export report" button. Always includes the MITRE IDs. */
export function reportToMarkdown(report: MatchReport): string {
  const winner = nationDef(report.winner).name;
  const loser = nationDef(report.loser).name;
  const lines: string[] = [
    `# After-action report: Season ${report.season}, Match ${report.match}`,
    '',
    `**${winner}** beat **${loser}** and ${howText(report)} after ${report.duration.toFixed(1)} simulated seconds.`,
    '',
    '_This is a simulation. No real system was attacked._',
    '',
    '## Doctrines',
    '',
    ...NATION_IDS.map((id) => `- ${nationDef(id).name}: ${DOCTRINES[report.doctrines[id]].name}`),
    '',
    '## Kill chain',
    '',
    ...report.steps.map((step, i) => {
      const tech = TECHNIQUES[step.tech];
      return `${i + 1}. **${NODES[step.node].name}**: ${tech.name} (MITRE ${tech.mitre}), ${tech.how}`;
    }),
    '',
    '## Every technique used',
    '',
    '| Technique | MITRE | Attempts | Successes | Detected | Success rate |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
    ...report.techniques.map((row) => {
      const tech = TECHNIQUES[row.tech];
      return `| ${tech.name} | ${tech.mitre} | ${row.attempts} | ${row.successes} | ${row.detections} | ${percent(row.successes, row.attempts)} |`;
    }),
    '',
    `## ${loser}'s key defensive moves`,
    '',
    ...(report.defense.length > 0
      ? report.defense.map((m) => `- ${m.worked ? '✅' : '❌'} ${m.action}: ${m.result}`)
      : ['- No defensive moves were recorded this match.']),
    '',
    '## Lessons for real defenders',
    '',
    ...report.lessons.map((lesson) => `- ${lesson}`),
    '',
  ];
  return lines.join('\n');
}

/** A safe file name such as "cyber-war-arena-report-s1-m3.md". */
export function reportFileName(report: MatchReport): string {
  return `cyber-war-arena-report-s${report.season}-m${report.match}.md`;
}

/** The report as HTML (all dynamic text is escaped). */
export function reportToHtml(report: MatchReport, showMitre: boolean): string {
  const winner = nationDef(report.winner);
  const loser = nationDef(report.loser);
  const mitre = (id: string): string => (showMitre ? ` <span class="mitre">${esc(id)}</span>` : '');
  return `
    <p class="report-lead"><b style="color:${winner.color}">${esc(winner.name)}</b> beat
      <b style="color:${loser.color}">${esc(loser.name)}</b> and ${esc(howText(report))}
      after ${report.duration.toFixed(1)} simulated seconds.</p>
    <h3>Doctrines</h3>
    <ul class="report-list">${NATION_IDS.map(
      (id) =>
        `<li><b style="color:${nationDef(id).color}">${esc(nationDef(id).name)}</b>: ${esc(DOCTRINES[report.doctrines[id]].name)}</li>`,
    ).join('')}</ul>
    <h3>Kill chain</h3>
    <ol class="report-list">${report.steps
      .map((step) => {
        const tech = TECHNIQUES[step.tech];
        return `<li><b>${esc(NODES[step.node].name)}</b>: ${esc(tech.name)}${mitre(tech.mitre)}<br><span class="muted0">${esc(tech.how)}</span></li>`;
      })
      .join('')}</ol>
    <h3>Every technique used</h3>
    <div class="table-wrap"><table class="report-table">
      <thead><tr><th scope="col">Technique</th><th scope="col">Attempts</th><th scope="col">Successes</th><th scope="col">Detected</th><th scope="col">Success rate</th></tr></thead>
      <tbody>${report.techniques
        .map((row) => {
          const tech = TECHNIQUES[row.tech];
          return `<tr><th scope="row">${esc(tech.name)}${mitre(tech.mitre)}</th><td>${row.attempts}</td><td>${row.successes}</td><td>${row.detections}</td><td>${percent(row.successes, row.attempts)}</td></tr>`;
        })
        .join('')}</tbody>
    </table></div>
    <h3>${esc(loser.name)}'s key defensive moves</h3>
    <ul class="report-list">${
      report.defense.length > 0
        ? report.defense
            .map(
              (m) =>
                `<li><span aria-hidden="true">${m.worked ? '✅' : '❌'}</span> <span class="sr-only">${m.worked ? 'Worked:' : 'Did not work:'}</span> ${esc(m.action)}: ${esc(m.result)}</li>`,
            )
            .join('')
        : '<li>No defensive moves were recorded this match.</li>'
    }</ul>
    <h3>Lessons for real defenders</h3>
    <ul class="report-list">${report.lessons.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
}

/** A modal dialog that shows one report, with Export and Close buttons. */
export class ReportDialog {
  private readonly dialog: HTMLDialogElement;
  private readonly body: HTMLElement;
  private readonly title: HTMLElement;
  private current: MatchReport | null = null;
  private showMitre = true;

  constructor(onClose: () => void) {
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'modal report-modal';
    this.dialog.setAttribute('aria-labelledby', 'reportTitle');
    this.dialog.innerHTML = `
      <div class="modal-head">
        <h2 id="reportTitle"></h2>
        <button type="button" class="close" aria-label="Close report">Close</button>
      </div>
      <div class="modal-body" id="reportBody" tabindex="0" role="region" aria-label="Report details"></div>
      <div class="modal-foot">
        <button type="button" class="export">Export report (Markdown)</button>
      </div>`;
    document.body.append(this.dialog);
    this.title = this.dialog.querySelector('#reportTitle') as HTMLElement;
    this.body = this.dialog.querySelector('#reportBody') as HTMLElement;
    (this.dialog.querySelector('.close') as HTMLButtonElement).addEventListener('click', () =>
      this.dialog.close(),
    );
    (this.dialog.querySelector('.export') as HTMLButtonElement).addEventListener('click', () =>
      this.export(),
    );
    this.dialog.addEventListener('close', onClose);
    // Clicking the dark backdrop (outside the dialog box) closes it.
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });
  }

  setShowMitre(show: boolean): void {
    this.showMitre = show;
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(report: MatchReport): void {
    this.current = report;
    this.title.textContent = `After-action report · Season ${report.season}, Match ${report.match}`;
    this.body.innerHTML = reportToHtml(report, this.showMitre);
    if (!this.dialog.open) this.dialog.showModal();
    this.body.scrollTop = 0;
  }

  private export(): void {
    const report = this.current;
    if (!report) return;
    const blob = new Blob([reportToMarkdown(report)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = reportFileName(report);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
