// The stage: owns the canvases, listens to simulation events, and draws everything each frame.
// It only READS the simulation state. All visual-only state (particles, trails, camera) lives here.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { TECHNIQUES } from '../sim/data/techniques';
import type { Engine } from '../sim/engine';
import type { SimEvent } from '../sim/events';
import { createBackground } from './background';
import { Camera } from './camera';
import { FOLLOW_ZOOM, focusSpot, involvesNation } from './spotlight';
import { Effects } from './effects';
import { Layout, curvePoint } from './layout';
import type { Point } from './layout';
import { NationsRenderer } from './nations';
import { drawReplay, replayVisible } from './replay';
import { Timeline, TIMELINE_HEIGHT } from './timeline';
import type { NationId, NodeId, Packet } from '../sim/types';

const WHITE = '#E8EDF2';
const RED = '#F87171';
const WEAPON_PURPLE = '#C4B5FD';
const TRAIL_LENGTH = 14;

export class Stage {
  readonly camera = new Camera();
  readonly effects = new Effects();
  private readonly timeline = new Timeline();
  private readonly nations = new NationsRenderer();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly timelineCtx: CanvasRenderingContext2D;
  private layout = new Layout(1200);
  private background: HTMLCanvasElement | null = null;
  private dpr = 1;
  /** Recent positions of each packet, for its glowing trail. */
  private trails = new Map<number, Point[]>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly timelineCanvas: HTMLCanvasElement,
    private readonly engine: Engine,
  ) {
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.timelineCtx = timelineCanvas.getContext('2d') as CanvasRenderingContext2D;
    engine.bus.onAny((event) => this.onEvent(event));
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  get currentLayout(): Layout {
    return this.layout;
  }

  /** True while the kill chain replay is on screen (the page shows a Skip button then). */
  get replaying(): boolean {
    const { state, cfg } = this.engine;
    if (state.phase !== 'intermission' || state.lastResult === null) return false;
    return replayVisible(cfg.intermissionSeconds - state.phaseTimer);
  }

  /** Forget all visual state (used when a new game starts). */
  reset(): void {
    this.effects.clear();
    this.timeline.clear();
    this.trails.clear();
    this.camera.scale = 1;
  }

  /** Show MITRE IDs in the replay overlay. */
  showMitre = true;

  /** The nation being followed (spotlight mode), or null for the whole war. */
  spotlight: NationId | null = null;

  /** Reduced effects: no shake, zoom or glitch, fewer particles, slower scan line. */
  setReduced(reduced: boolean): void {
    this.camera.reduced = reduced;
    this.effects.reduced = reduced;
    if (reduced) this.camera.scale = 1;
  }

  resize(): void {
    const width = this.canvas.clientWidth || 1200;
    this.dpr = window.devicePixelRatio || 1;
    this.layout = new Layout(width);
    this.canvas.style.height = `${this.layout.height}px`;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(this.layout.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const tlWidth = this.timelineCanvas.clientWidth || width;
    this.timelineCanvas.width = Math.round(tlWidth * this.dpr);
    this.timelineCanvas.height = Math.round(TIMELINE_HEIGHT * this.dpr);
    this.timelineCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.background = createBackground(width, this.layout.height, this.dpr);
    this.nations.resize(width, this.layout.height, this.dpr);
  }

  /** Move the visual effects forward by the sim time that just passed. */
  advance(simDt: number): void {
    if (simDt <= 0) return;
    this.effects.update(simDt);
    this.camera.update(simDt);
    const live = new Set<number>();
    for (const packet of this.engine.state.packets) {
      live.add(packet.id);
      const trail = this.trails.get(packet.id) ?? [];
      trail.push(this.packetPosition(packet));
      if (trail.length > TRAIL_LENGTH) trail.shift();
      this.trails.set(packet.id, trail);
    }
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
  }

  // ---- Events -> visuals ------------------------------------------------------------------------

  private pos(nation: NationId, node: NodeId | 'honey'): Point {
    return this.layout.nodePos(nation, node);
  }

  /** Big-event zoom, but while following a nation only its own events may pull the camera. */
  private zoomFor(e: SimEvent, point: Point, scale: number): void {
    if (this.spotlight && !involvesNation(e, this.spotlight)) return;
    this.camera.zoomTo(point, scale);
  }

  private onEvent(e: SimEvent): void {
    const name = (id: NationId): string => nationDef(id).name;
    const color = (id: NationId): string => nationDef(id).color;
    const fx = this.effects;

    switch (e.type) {
      case 'matchStarted': {
        this.timeline.clear();
        this.trails.clear();
        fx.particles = [];
        fx.rings = [];
        const phase = this.engine.state.phase;
        if (phase === 'champion') break;
        if (e.season === 1 && e.match === 1) {
          fx.banner('SEASON 1', 'Match 1 · three AI nations, zero experience', WHITE);
        } else {
          fx.banner(
            `MATCH ${e.match}`,
            'Networks restored · every nation keeps what it learned',
            WHITE,
          );
        }
        break;
      }
      case 'breach': {
        const p = this.pos(e.defender, e.target);
        const big = e.target === 'dc' || e.tech === 'zeroday';
        fx.glitch(`${e.defender}:${e.target}`);
        fx.burst(p.x, p.y, color(e.attacker), big ? 44 : 16);
        this.camera.kick(e.target === 'dc' ? 9 : 3);
        this.timeline.add(e.time, color(e.attacker), e.target === 'dc');
        if (e.tech === 'zeroday') {
          this.zoomFor(e, p, 1.4);
          fx.banner(
            'ZERO-DAY',
            `${name(e.attacker)} used an unknown weakness against ${name(e.defender)}`,
            RED,
          );
        } else if (e.target === 'dc') {
          this.zoomFor(e, p, 1.45);
          fx.banner(
            'DOMAIN CONTROLLER BREACHED',
            `${name(e.attacker)} holds the keys to ${name(e.defender)}'s kingdom`,
            color(e.attacker),
          );
        } else if (e.target === 'db') {
          this.zoomFor(e, p, 1.35);
          fx.banner(
            'VAULT REACHED',
            `${name(e.attacker)} is inside ${name(e.defender)}'s crown jewels`,
            color(e.attacker),
          );
        }
        break;
      }
      case 'blocked': {
        const p = this.pos(e.defender, e.target);
        fx.ring(p.x, p.y, color(e.defender), 12, undefined, true);
        break;
      }
      case 'detected': {
        const p = this.pos(e.defender, e.target);
        fx.ring(p.x, p.y, RED, 10, 'DETECTED');
        this.timeline.add(e.time, RED);
        break;
      }
      case 'honeypotTrap': {
        const p = this.pos(e.defender, 'honey');
        fx.ring(p.x, p.y, color(e.defender), 10, 'TRAPPED');
        this.timeline.add(e.time, color(e.defender));
        break;
      }
      case 'ransomRestored': {
        const p = this.pos(e.defender, 'db');
        fx.ring(p.x, p.y, color(e.defender), 12, 'RESTORED');
        this.timeline.add(e.time, color(e.defender), true);
        break;
      }
      case 'evasion': {
        const p = this.pos(e.defender, e.target);
        fx.ring(p.x, p.y, color(e.attacker), 8, 'BLINDED');
        this.timeline.add(e.time, color(e.attacker));
        break;
      }
      case 'persistence': {
        const p = this.pos(e.defender, e.node);
        fx.ring(p.x, p.y, color(e.attacker), 8, 'ANCHORED');
        this.timeline.add(e.time, color(e.attacker));
        break;
      }
      case 'huntStarted': {
        const p = this.pos(e.nation, e.node);
        fx.ring(p.x, p.y, WHITE, 6, 'HUNTING');
        break;
      }
      case 'evicted':
        if (e.by !== 'detection') this.timeline.add(e.time, color(e.defender));
        break;
      case 'segmented': {
        const p = this.pos(e.nation, 'file');
        fx.ring(p.x, p.y, RED, 8, 'SEGMENTED');
        break;
      }
      case 'intelShared': {
        const p = this.pos(e.to, 'file');
        fx.ring(p.x, p.y, WHITE, 8, 'INTEL SHARED');
        break;
      }
      case 'newVersion':
        fx.banner(
          `NEW WEAPON: ${TECHNIQUES[e.tech].name.toUpperCase()} v${e.version}`,
          `${name(e.attacker)} bypasses half of ${name(e.defender)}'s defenses`,
          WEAPON_PURPLE,
        );
        this.timeline.add(e.time, WEAPON_PURPLE, true);
        break;
      case 'allianceFormed':
        fx.banner(
          'ALLIANCE FORMED',
          `${name(e.a)} and ${name(e.b)} unite against ${name(e.leader)}`,
          WHITE,
        );
        this.timeline.add(e.time, WHITE, true);
        break;
      case 'betrayal':
        fx.banner(
          'BETRAYAL!',
          `${name(e.betrayer)} turns on ${name(e.victim)}, using everything it learned as an ally`,
          color(e.betrayer),
        );
        this.timeline.add(e.time, color(e.betrayer), true);
        break;
      case 'matchWon': {
        const p = this.pos(e.loser, 'db');
        fx.burst(p.x, p.y, color(e.winner), 100);
        this.camera.kick(14);
        this.camera.slowMotion(0.35);
        this.zoomFor(e, p, 1.35);
        this.timeline.add(e.time, color(e.winner), true);
        fx.banner(
          e.how === 'ransom' ? 'RANSOMWARE DEPLOYED' : 'CROWN JEWELS STOLEN',
          `${name(e.winner).toUpperCase()} WINS MATCH ${e.match} · DOCTRINE: ${DOCTRINES[e.doctrine].name.toUpperCase()}`,
          color(e.winner),
        );
        break;
      }
      case 'seasonWon':
        fx.banner(
          `SEASON ${e.season} CHAMPION`,
          `${name(e.champion).toUpperCase()} · ${e.wins} WINS`,
          color(e.champion),
          true,
        );
        break;
      default:
        break;
    }
    // Spotlight: a gentle zoom toward whatever the followed nation is doing or suffering.
    if (this.spotlight && involvesNation(e, this.spotlight)) {
      const spot = focusSpot(e);
      if (spot) this.camera.zoomTo(this.pos(spot.nation, spot.node), FOLLOW_ZOOM);
    }
  }

  // ---- Drawing ----------------------------------------------------------------------------------

  private packetPosition(packet: Packet): Point {
    const from = packet.from
      ? this.pos(packet.defender, packet.from)
      : this.layout.entryPoint(packet.defender);
    const to = this.pos(packet.defender, packet.honeypot ? 'honey' : packet.target);
    return curvePoint(from, to, Math.min(1, packet.t));
  }

  /** Draw one frame. `seconds` is wall-clock time, used for the always-moving background effects. */
  draw(seconds: number): void {
    const { ctx, layout } = this;
    const { width: W, height: H } = layout;
    const state = this.engine.state;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (this.background) ctx.drawImage(this.background, 0, 0, W, H);
    this.camera.apply(ctx);

    if (layout.mode === 'tri') this.drawRadar(seconds);
    else this.drawBus(seconds);
    this.drawScanLine(seconds);
    this.drawAlliance(seconds);

    this.nations.draw(ctx, state, layout, this.effects, this.dpr, seconds);
    this.drawSpotlightMark(seconds);
    this.drawPackets();
    this.effects.drawWorld(ctx);
    ctx.restore();

    this.drawBrackets();

    const result = state.lastResult;
    const elapsed =
      state.phase === 'intermission' ? this.engine.cfg.intermissionSeconds - state.phaseTimer : 0;
    const replaying = result !== null && replayVisible(elapsed);
    if (result && replaying) drawReplay(ctx, layout, result, elapsed, this.showMitre);
    if (!replaying) this.effects.drawBanner(ctx, W, H);

    this.timeline.draw(this.timelineCtx, this.timelineCanvas.clientWidth || W, state.clock);
  }

  /** A "FOLLOWING" frame around the followed nation's name tag (not color alone: it has words). */
  private drawSpotlightMark(t: number): void {
    if (!this.spotlight) return;
    const { ctx, layout } = this;
    const def = nationDef(this.spotlight);
    const label = layout.labelPos(this.spotlight);
    const doctrine =
      DOCTRINES[this.engine.state.nations.find((n) => n.id === def.id)?.doc ?? 'blitz'];
    const text = `${def.letter} · ${def.name.toUpperCase()} · ${doctrine.name}`;
    ctx.save();
    ctx.font = '600 13px "Chakra Petch", sans-serif';
    const width = ctx.measureText(text).width;
    const left = label.align === 'center' ? label.x - width / 2 : label.x;
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
    ctx.beginPath();
    ctx.roundRect(left - 8, label.y - 16, width + 16, 24, 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = def.color;
    ctx.font = '600 10px Inter, sans-serif';
    ctx.textAlign = label.align === 'center' ? 'center' : 'left';
    ctx.fillText('FOLLOWING', label.align === 'center' ? label.x : left, label.y + 22);
    ctx.restore();
  }

  /** Desktop: rotating radar sweep, three rings and the "INTERNET" hub in the middle. */
  private drawRadar(t: number): void {
    const { ctx, layout } = this;
    const hub = layout.hub();
    const radius = layout.radarRadius;
    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.rotate(t * 0.7);
    const sweepRadius = radius * 1.02;
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, sweepRadius);
    gradient.addColorStop(0, 'rgba(34,211,238,.2)');
    gradient.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, sweepRadius, -0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const f of [0.35, 0.7, 1]) {
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, radius * f, 0, 7);
      ctx.strokeStyle = 'rgba(58,74,92,.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.setLineDash([3, 5]);
    ctx.lineDashOffset = -t * 10;
    ctx.strokeStyle = '#3A4654';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 24, 0, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#6B7886';
    ctx.font = '600 9px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INTERNET', hub.x, hub.y + 3);
  }

  /** Phone: row separators and the dashed "internet bus" line on the left. */
  private drawBus(t: number): void {
    const { ctx, layout } = this;
    const { width: W, height: H, busX } = layout;
    for (let i = 1; i < 3; i++) {
      const y = layout.row(i).top;
      ctx.strokeStyle = '#16202B';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3A4654';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -t * 14;
    ctx.beginPath();
    ctx.moveTo(busX, 10);
    ctx.lineTo(busX, H - 10);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 6; i++) {
      const y = (t * 70 + (i * H) / 6) % H;
      ctx.fillStyle = 'rgba(34,211,238,.6)';
      ctx.fillRect(busX - 1.5, y, 3, 6);
    }
    ctx.save();
    ctx.translate(busX - 11, H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#6B7886';
    ctx.font = '600 9px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INTERNET', 0, 0);
    ctx.restore();
  }

  private drawScanLine(t: number): void {
    const { ctx, layout } = this;
    // Slower when effects are reduced.
    const speed = this.camera.reduced ? 18 : 55;
    const y = ((t * speed) % (layout.height + 120)) - 60;
    const gradient = ctx.createLinearGradient(0, y - 30, 0, y + 30);
    gradient.addColorStop(0, 'rgba(34,211,238,0)');
    gradient.addColorStop(0.5, 'rgba(34,211,238,.09)');
    gradient.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, y - 30, layout.width, 60);
  }

  /** A dashed curve between allied nations, with an ALLIANCE label. */
  private drawAlliance(t: number): void {
    const { ctx, layout } = this;
    const allied = this.engine.state.nations.find((n) => n.ally !== null);
    if (!allied || !allied.ally) return;
    const p = this.pos(allied.id, 'file');
    const q = this.pos(allied.ally, 'file');
    const rows = layout.mode === 'rows';
    const c = rows ? { x: layout.width - 14, y: (p.y + q.y) / 2 } : layout.hub();
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -t * 20;
    ctx.strokeStyle = 'rgba(232,237,242,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(c.x, c.y, q.x, q.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = WHITE;
    ctx.font = '600 10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'ALLIANCE',
      (p.x + q.x + 2 * c.x) / 4 - (rows ? 24 : 0),
      (p.y + q.y + 2 * c.y) / 4 - 6,
    );
  }

  private drawPackets(): void {
    const { ctx, layout } = this;
    const S = layout.scale;
    for (const packet of this.engine.state.packets) {
      const attacker = nationDef(packet.attacker);
      const color = packet.tech === 'zeroday' ? RED : attacker.color;
      const trail = this.trails.get(packet.id) ?? [];
      trail.forEach((q, i) => {
        ctx.globalAlpha = (i / trail.length) * 0.7;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 1.5 + i / 6, 0, 7);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      const q = this.packetPosition(packet);
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(q.x, q.y, packet.tech === 'zeroday' ? 6 : 4.5, 0, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      const version =
        this.engine.state.nations.find((n) => n.id === packet.attacker)?.ver[packet.tech] ?? 1;
      ctx.fillStyle = color;
      ctx.font = `600 ${S < 0.8 ? 9 : 10}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(
        TECHNIQUES[packet.tech].name + (version > 1 ? ` v${version}` : ''),
        q.x,
        q.y - 11,
      );
    }
  }

  /** Cyan corner brackets that frame the stage. */
  private drawBrackets(): void {
    const { ctx, layout } = this;
    const { width: W, height: H } = layout;
    const L = 18;
    const m = 8;
    ctx.strokeStyle = '#4FD1E8';
    ctx.lineWidth = 2;
    const corners: [number, number, number, number][] = [
      [m, m, 1, 1],
      [W - m, m, -1, 1],
      [m, H - m, 1, -1],
      [W - m, H - m, -1, -1],
    ];
    for (const [x, y, a, b] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + b * L);
      ctx.lineTo(x, y);
      ctx.lineTo(x + a * L, y);
      ctx.stroke();
    }
  }
}
