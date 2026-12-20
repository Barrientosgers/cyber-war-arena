// Stage geometry (B8): where every machine is drawn. Pure maths, no canvas calls, so it is easy to test.
//
// Two layouts:
//  - 'tri'  (desktop): the three nations sit around a central "internet" hub, each pointing outward.
//  - 'rows' (phone):   the nations are stacked as three rows with an "internet bus" line on the left.

import { NATION_IDS, nationDef } from '../sim/config';
import { HONEYPOT_DECOY, NODES } from '../sim/data/network';
import type { NationId, NodeId } from '../sim/types';

export type LayoutMode = 'tri' | 'rows';

export interface Point {
  x: number;
  y: number;
}

/** The stage is narrower than this many CSS pixels -> phone layout. */
export const PHONE_BREAKPOINT = 640;

export class Layout {
  readonly mode: LayoutMode;
  readonly width: number;
  readonly height: number;
  /** Size factor for machines, text and effects (smaller on small stages). */
  readonly scale: number;

  // Desktop geometry
  private readonly triCenter: Point;
  private readonly innerRadius: number;
  private readonly outerRadius: number;
  private readonly spacing: number;
  // Phone geometry
  private readonly rowTop = 6;
  private readonly rowHeight: number;
  readonly busX: number;
  private readonly rowStartX: number;
  private readonly rowEndX: number;
  private readonly rowSpacing: number;

  constructor(width: number) {
    this.width = width;
    this.mode = width < PHONE_BREAKPOINT ? 'rows' : 'tri';
    this.height =
      this.mode === 'rows'
        ? Math.round(Math.max(540, Math.min(640, width * 1.55)))
        : Math.min(640, Math.max(540, width * 0.5));
    this.scale =
      this.mode === 'rows'
        ? Math.max(0.72, Math.min(1, width / 480))
        : Math.max(0.6, Math.min(1, Math.min(width, this.height) / 560));

    const m = Math.min(width, this.height);
    this.innerRadius = m * 0.12;
    this.outerRadius = Math.min(width * 0.36, this.height * 0.46);
    this.triCenter = {
      x: width / 2,
      y: Math.min(this.height * 0.63, this.innerRadius + this.outerRadius + 62),
    };
    this.spacing = m * 0.05;

    this.rowHeight = (this.height - 12) / 3;
    this.busX = Math.max(24, width * 0.065);
    this.rowStartX = this.busX + 36;
    this.rowEndX = width - 30;
    this.rowSpacing = this.rowHeight * 0.15;
  }

  /** The internet hub (desktop). */
  hub(): Point {
    return { ...this.triCenter };
  }

  /** Where attacks from the internet enter a nation's network. */
  entryPoint(defender: NationId): Point {
    if (this.mode === 'rows') return { x: this.busX, y: this.nodePos(defender, 'file').y };
    return this.hub();
  }

  /** Screen position of a machine (or the honeypot decoy) in a nation's network. */
  nodePos(nation: NationId, node: NodeId | 'honey'): Point {
    const spec =
      node === 'honey'
        ? this.mode === 'rows'
          ? HONEYPOT_DECOY.phone
          : HONEYPOT_DECOY.desktop
        : NODES[node];
    const depth = 'depth' in spec ? spec.depth : 0;
    const offset = spec.offset;

    if (this.mode === 'rows') {
      const row = NATION_IDS.indexOf(nation);
      const centerY = this.rowTop + this.rowHeight * row + this.rowHeight * 0.57;
      return {
        x: this.rowStartX + depth * (this.rowEndX - this.rowStartX),
        y: centerY + offset * this.rowSpacing,
      };
    }
    const d = this.direction(nation);
    const radius = this.innerRadius + depth * this.outerRadius;
    const sideways = offset * this.spacing;
    return {
      x: this.triCenter.x + d.dx * radius + d.px * sideways,
      y: this.triCenter.y + d.dy * radius + d.py * sideways,
    };
  }

  /** Where the nation's name tag goes. */
  labelPos(nation: NationId): { x: number; y: number; align: 'left' | 'center' } {
    if (this.mode === 'rows') {
      const row = NATION_IDS.indexOf(nation);
      return { x: this.rowStartX - 6, y: this.rowTop + this.rowHeight * row + 18, align: 'left' };
    }
    const d = this.direction(nation);
    const file = this.nodePos(nation, 'file');
    return {
      x: file.x - d.px * this.spacing * 2.9,
      y: file.y - d.py * this.spacing * 2.9,
      align: 'center',
    };
  }

  /** Radius of the outer radar ring (desktop). */
  get radarRadius(): number {
    return this.innerRadius + this.outerRadius;
  }

  /** Top of row i and the row height (phone). */
  row(index: number): { top: number; height: number } {
    return { top: this.rowTop + this.rowHeight * index, height: this.rowHeight };
  }

  /** Unit vectors for a nation: dx,dy points outward from the hub; px,py is sideways. */
  private direction(nation: NationId): { dx: number; dy: number; px: number; py: number } {
    const angle = (nationDef(nation).angle * Math.PI) / 180;
    return { dx: Math.cos(angle), dy: Math.sin(angle), px: -Math.sin(angle), py: Math.cos(angle) };
  }
}

/** A point on the curved flight path of an attack (a quadratic curve bowed 40 px to one side). */
export function curvePoint(from: Point, to: Point, t: number): Point {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const qx = mx - (dy / length) * 40;
  const qy = my + (dx / length) * 40;
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * qx + t * t * to.x,
    y: u * u * from.y + 2 * u * t * qy + t * t * to.y,
  };
}
