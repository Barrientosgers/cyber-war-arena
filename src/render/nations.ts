// Drawing the three nation networks: territory zones, links with traffic, machines and labels.

import { nationDef } from '../sim/config';
import { DOCTRINES } from '../sim/data/doctrines';
import { LINKS, NODE_IDS, NODES } from '../sim/data/network';
import type { NodeDef, NodeIcon } from '../sim/data/network';
import { ATTACK_TECHS, TECHNIQUES } from '../sim/data/techniques';
import type { GameState, Nation, NodeId, TechStage } from '../sim/types';
import type { Effects } from './effects';
import type { Layout, Point } from './layout';

/** Average defense of a nation against the techniques of one stage (drawn as a ring on machines). */
function averageDefense(nation: Nation, stage: TechStage): number {
  const techs = ATTACK_TECHS.filter((k) => TECHNIQUES[k].stage === stage);
  return techs.reduce((sum, k) => sum + nation.def[k], 0) / techs.length;
}

/** Convex hull (Andrew's monotone chain): the outline that wraps a nation's machines. */
function convexHull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  const upper: Point[] = [];
  for (const p of pts) {
    while (
      lower.length > 1 &&
      cross(lower[lower.length - 2] as Point, lower[lower.length - 1] as Point, p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  for (const p of [...pts].reverse()) {
    while (
      upper.length > 1 &&
      cross(upper[upper.length - 2] as Point, upper[upper.length - 1] as Point, p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
}

function drawIcon(ctx: CanvasRenderingContext2D, icon: NodeIcon, color: string): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  if (icon === 'laptop') {
    ctx.strokeRect(-5, -4, 10, 7);
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(7, 4);
    ctx.stroke();
  } else if (icon === 'server') {
    ctx.strokeRect(-5, -6, 10, 4.5);
    ctx.strokeRect(-5, 1, 10, 4.5);
  } else if (icon === 'mail') {
    ctx.strokeRect(-6, -4, 12, 8);
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(0, 1);
    ctx.lineTo(6, -4);
    ctx.stroke();
  } else if (icon === 'key') {
    ctx.beginPath();
    ctx.arc(-3, 0, 3.5, 0, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(5, 3);
    ctx.stroke();
  } else {
    // star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 3 : 7;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
  }
}

export class NationsRenderer {
  /** Offscreen layer: territory zones are drawn solid here, then composited with low alpha. */
  private layer = document.createElement('canvas');

  resize(width: number, height: number, dpr: number): void {
    this.layer.width = Math.round(width * dpr);
    this.layer.height = Math.round(height * dpr);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    layout: Layout,
    effects: Effects,
    dpr: number,
    seconds: number,
  ): void {
    for (const nation of state.nations)
      this.drawNation(ctx, nation, state, layout, effects, dpr, seconds);
  }

  private drawNation(
    ctx: CanvasRenderingContext2D,
    nation: Nation,
    state: GameState,
    layout: Layout,
    effects: Effects,
    dpr: number,
    t: number,
  ): void {
    const def = nationDef(nation.id);
    const S = layout.scale;
    const foes = state.nations.filter((n) => n.id !== nation.id);
    const underAttack = foes.some((x) => x.held[nation.id].length > 0);
    const pos = (node: NodeId | 'honey'): Point => layout.nodePos(nation.id, node);

    // ---- Territory zone: hull drawn solid on the layer, then composited at low alpha ----------
    const hull = convexHull(NODE_IDS.map((id) => pos(id)));
    const lg = this.layer.getContext('2d') as CanvasRenderingContext2D;
    lg.setTransform(dpr, 0, 0, dpr, 0, 0);
    lg.clearRect(0, 0, layout.width, layout.height);
    lg.beginPath();
    hull.forEach((p, i) => (i ? lg.lineTo(p.x, p.y) : lg.moveTo(p.x, p.y)));
    lg.closePath();
    lg.lineJoin = 'round';
    lg.lineWidth = 46 * S;
    lg.fillStyle = lg.strokeStyle = def.color;
    lg.stroke();
    lg.fill();
    ctx.save();
    ctx.globalAlpha = underAttack ? 0.13 + 0.06 * Math.sin(t * 6) : 0.11;
    ctx.drawImage(this.layer, 0, 0, layout.width, layout.height);
    ctx.restore();

    if (underAttack) {
      ctx.save();
      ctx.beginPath();
      hull.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -t * 18;
      ctx.strokeStyle = `rgba(248,113,113,${0.45 + 0.3 * Math.sin(t * 6)})`;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // ---- Links, with traffic dots moving along them --------------------------------------------
    ctx.lineWidth = 1.4;
    Object.entries(LINKS).forEach(([from, targets], linkIndex) => {
      (targets ?? []).forEach((to, targetIndex) => {
        const p = pos(from as NodeId);
        const q = pos(to);
        const attacker = foes.find(
          (x) => x.held[nation.id].includes(from as NodeId) && x.held[nation.id].includes(to),
        );
        const cut = nation.seg > 0 && from === 'file' && to === 'db';
        ctx.strokeStyle = cut
          ? '#F8717166'
          : attacker
            ? nationDef(attacker.id).color + 'cc'
            : '#243040';
        ctx.setLineDash(cut ? [3, 4] : []);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (cut) {
          const mx = (p.x + q.x) / 2;
          const my = (p.y + q.y) / 2;
          ctx.strokeStyle = '#F87171';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(mx - 6, my - 6);
          ctx.lineTo(mx + 6, my + 6);
          ctx.moveTo(mx + 6, my - 6);
          ctx.lineTo(mx - 6, my + 6);
          ctx.stroke();
          ctx.lineWidth = 1.4;
        } else if (attacker) {
          // The attacker controls this link: bigger dots in its color stream toward the defender's core.
          for (let j = 0; j < 3; j++) {
            const f = (t * 0.9 + j / 3 + linkIndex * 0.13) % 1;
            ctx.fillStyle = nationDef(attacker.id).color;
            ctx.beginPath();
            ctx.arc(q.x + (p.x - q.x) * f, q.y + (p.y - q.y) * f, 3, 0, 7);
            ctx.fill();
          }
        } else {
          const f = (t * 0.25 + linkIndex * 0.21 + targetIndex * 0.37) % 1;
          ctx.fillStyle = def.color;
          ctx.beginPath();
          ctx.arc(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, 2, 0, 7);
          ctx.fill();
        }
      });
    });

    // ---- Honeypot decoy ---------------------------------------------------------------------------
    if (nation.honey > 0) {
      const h = pos('honey');
      ctx.setLineDash([3, 3]);
      ctx.lineDashOffset = -t * 8;
      hexPath(ctx, h.x, h.y, (10 + Math.sin(t * 3)) * S);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = def.color + '22';
      ctx.fill();
      ctx.fillStyle = '#8A97A5';
      ctx.font = '10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Decoy', h.x, h.y + 20 * S + 2);
    }

    // ---- Machines -------------------------------------------------------------------------------
    for (const id of NODE_IDS) {
      this.drawMachine(ctx, nation, NODES[id], pos(id), foes, effects, S, t);
    }

    // ---- Name tag with letter badge --------------------------------------------------------------
    const label = layout.labelPos(nation.id);
    ctx.fillStyle = def.color;
    ctx.font = '600 13px "Chakra Petch", sans-serif';
    ctx.textAlign = label.align;
    ctx.fillText(
      `${def.letter} · ${def.name.toUpperCase()} · ${DOCTRINES[nation.doc].name}`,
      label.x,
      label.y,
    );
  }

  private drawMachine(
    ctx: CanvasRenderingContext2D,
    nation: Nation,
    node: NodeDef,
    p: Point,
    foes: Nation[],
    effects: Effects,
    S: number,
    t: number,
  ): void {
    const def = nationDef(nation.id);
    const holders = foes.filter((x) => x.held[nation.id].includes(node.id));
    const captor = holders[0];
    const captorColor = captor ? nationDef(captor.id).color : null;
    const r = node.id === 'db' ? 14 : node.entry ? 9 : 11;
    const glitchX = effects.isGlitching(`${nation.id}:${node.id}`) ? (Math.random() - 0.5) * 6 : 0;
    const defenseLevel = node.entry
      ? averageDefense(nation, 'entry')
      : node.id === 'db'
        ? (nation.def.exfil + nation.def.ransom) / 2
        : averageDefense(nation, 'lateral');

    ctx.save();
    ctx.translate(p.x + glitchX, p.y);
    ctx.scale(S, S);

    // White ring: how hardened the machine is.
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * defenseLevel);
    ctx.strokeStyle = 'rgba(232,237,242,.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (captor && captorColor) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 9 + Math.sin(t * 5) * 1.5, 0, 7);
      ctx.fillStyle = captorColor + '2a';
      ctx.fill();
      const second = holders[1];
      if (second) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 7, 0, 7);
        ctx.strokeStyle = nationDef(second.id).color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (holders.some((x) => x.anch.includes(`${nation.id}:${node.id}`))) {
        // Dashed outer ring: persistence anchor.
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 13, 0, 7);
        ctx.strokeStyle = captorColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // The machine itself, with glow (brighter and in the captor's color when captured).
    ctx.shadowColor = captorColor ?? def.color;
    ctx.shadowBlur = captor ? 16 : 8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.fillStyle = captorColor ?? '#111821';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = def.color;
    ctx.stroke();
    ctx.shadowBlur = 0;
    drawIcon(ctx, node.icon, captor ? '#070B10' : def.color);

    // Letter badge (A / E / N): the owner's letter, or the captor's letter once captured, so
    // nations are never told apart by color alone.
    const badgeColor = captorColor ?? def.color;
    const badgeLetter = captor ? nationDef(captor.id).letter : def.letter;
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.85, 5.5, 0, 7);
    ctx.fillStyle = badgeColor;
    ctx.fill();
    ctx.fillStyle = '#070B10';
    ctx.font = '700 8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeLetter, r * 0.85, -r * 0.85 + 2.8);
    ctx.restore();

    if (node.labeled && (S > 0.7 || node.id === 'db')) {
      ctx.fillStyle = '#8A97A5';
      ctx.font = '10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(node.name, p.x, p.y + r * S + 14);
    }
    if (node.id === 'db' && nation.backup) {
      ctx.fillStyle = '#E8EDF2';
      ctx.font = '600 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BACKED UP', p.x, p.y - r * S - 9);
    }
  }
}
