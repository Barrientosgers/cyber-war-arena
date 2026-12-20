import { describe, expect, it } from 'vitest';
import { NATION_IDS } from '../../src/sim/config';
import { NODE_IDS } from '../../src/sim/data/network';
import { Layout, PHONE_BREAKPOINT, curvePoint } from '../../src/render/layout';

describe('Layout mode and size', () => {
  it('uses the phone layout below 640 px and the desktop layout from 640 px', () => {
    expect(new Layout(PHONE_BREAKPOINT - 1).mode).toBe('rows');
    expect(new Layout(PHONE_BREAKPOINT).mode).toBe('tri');
    expect(new Layout(360).mode).toBe('rows');
    expect(new Layout(1280).mode).toBe('tri');
  });

  it('desktop height is clamp(540, W*0.5, 640)', () => {
    expect(new Layout(700).height).toBe(540);
    expect(new Layout(1100).height).toBe(550);
    expect(new Layout(1920).height).toBe(640);
  });

  it('phone height is clamp(540, W*1.55, 640)', () => {
    expect(new Layout(360).height).toBe(558);
    expect(new Layout(390).height).toBe(605);
    expect(new Layout(450).height).toBe(640);
  });

  it('machine scale stays in range', () => {
    for (const w of [360, 390, 640, 768, 1280, 1920]) {
      const s = new Layout(w).scale;
      expect(s).toBeGreaterThanOrEqual(0.6);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
});

describe.each([360, 390, 640, 768, 1280, 1920])('Layout positions at %i px', (width) => {
  const layout = new Layout(width);

  it('keeps every machine and the decoy inside the stage', () => {
    for (const nation of NATION_IDS) {
      for (const node of [...NODE_IDS, 'honey' as const]) {
        const p = layout.nodePos(nation, node);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(layout.width);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(layout.height);
      }
    }
  });

  it('puts deeper machines farther from the internet entry', () => {
    for (const nation of NATION_IDS) {
      const entry = layout.entryPoint(nation);
      const dist = (n: 'mail' | 'file' | 'db'): number => {
        const p = layout.nodePos(nation, n);
        return Math.hypot(p.x - entry.x, p.y - entry.y);
      };
      expect(dist('mail')).toBeLessThan(dist('file'));
      expect(dist('file')).toBeLessThan(dist('db'));
    }
  });
});

describe('Layout specifics', () => {
  it('desktop: nations are spread around the hub (Aurora on top)', () => {
    const layout = new Layout(1280);
    const hub = layout.hub();
    const aurora = layout.nodePos('aurora', 'db');
    const ember = layout.nodePos('ember', 'db');
    const nyx = layout.nodePos('nyx', 'db');
    expect(aurora.y).toBeLessThan(hub.y);
    expect(ember.x).toBeGreaterThan(hub.x);
    expect(nyx.x).toBeLessThan(hub.x);
  });

  it('phone: nations are stacked top to bottom and the entry is the left bus', () => {
    const layout = new Layout(390);
    const ys = NATION_IDS.map((n) => layout.nodePos(n, 'file').y);
    expect(ys[0]).toBeLessThan(ys[1] as number);
    expect(ys[1]).toBeLessThan(ys[2] as number);
    expect(layout.entryPoint('ember').x).toBe(layout.busX);
  });
});

describe('curvePoint', () => {
  it('starts at the origin and ends at the target', () => {
    const from = { x: 10, y: 20 };
    const to = { x: 200, y: 120 };
    expect(curvePoint(from, to, 0)).toEqual(from);
    const end = curvePoint(from, to, 1);
    expect(end.x).toBeCloseTo(200);
    expect(end.y).toBeCloseTo(120);
  });

  it('bows away from the straight line in the middle', () => {
    const mid = curvePoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.5);
    expect(mid.x).toBeCloseTo(50);
    expect(Math.abs(mid.y)).toBeGreaterThan(10);
  });
});
