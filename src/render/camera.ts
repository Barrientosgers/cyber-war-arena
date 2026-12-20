// Camera effects: zoom toward the action, screen shake, and slow motion.
// "Slow motion" does not change the sim; the main loop just feeds the sim fewer seconds per frame.

import type { Point } from './layout';

export class Camera {
  scale = 1;
  private targetScale = 1;
  private focus: Point = { x: 0, y: 0 };
  private hold = 0;
  private shakeAmount = 0;
  /** 1 = normal speed. Lower = slow motion. Recovers by itself. */
  slow = 1;
  /** When true: no zoom and no shake (prefers-reduced-motion or the "Reduced effects" setting). */
  reduced = false;

  /** Zoom toward a point for a moment (1.35 to 1.45 on big events). */
  zoomTo(point: Point, scale: number): void {
    if (this.reduced) return;
    this.focus = point;
    this.targetScale = scale;
    this.hold = 1.4;
  }

  kick(amount: number): void {
    if (this.reduced) return;
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  slowMotion(factor: number): void {
    this.slow = Math.min(this.slow, factor);
  }

  /** `dt` is the sim time that passed this frame. */
  update(dt: number): void {
    this.hold -= dt;
    if (this.hold <= 0) this.targetScale = 1;
    this.scale += (this.targetScale - this.scale) * Math.min(1, dt * 4);
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 30);
    this.slow = Math.min(1, this.slow + dt * 0.25);
  }

  /** Apply zoom and shake to the canvas (call between save() and restore()). */
  apply(ctx: CanvasRenderingContext2D): void {
    if (this.scale > 1.005) {
      ctx.translate(this.focus.x, this.focus.y);
      ctx.scale(this.scale, this.scale);
      ctx.translate(-this.focus.x, -this.focus.y);
    }
    if (this.shakeAmount > 0) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakeAmount,
        (Math.random() - 0.5) * this.shakeAmount,
      );
    }
  }
}
