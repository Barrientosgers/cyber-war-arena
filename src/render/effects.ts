// Short-lived visual effects: particle bursts, expanding rings with labels, shields, node glitches
// and the big center-stage banners. None of this affects the simulation.

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface Ring {
  x: number;
  y: number;
  color: string;
  radius: number;
  life: number;
  label?: string;
  /** Draw a shield arc instead of a full ring (an attack was blocked). */
  shield?: boolean;
}

export interface Banner {
  title: string;
  subtitle: string;
  color: string;
  life: number;
  max: number;
}

const MAX_PARTICLES = 400;
const MAX_RINGS = 40;

export class Effects {
  particles: Particle[] = [];
  rings: Ring[] = [];
  banners: Banner[] = [];
  /** Seconds of glitch left per machine, keyed "nation:node". */
  private glitches = new Map<string, number>();
  /** Fewer particles, no glitch (reduced effects). */
  reduced = false;

  clear(): void {
    this.particles = [];
    this.rings = [];
    this.banners = [];
    this.glitches.clear();
  }

  burst(x: number, y: number, color: string, count: number): void {
    const n = this.reduced ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * 7;
      const speed = 40 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        color,
      });
    }
  }

  ring(x: number, y: number, color: string, radius: number, label?: string, shield = false): void {
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({ x, y, color, radius, life: 1, label, shield });
  }

  banner(title: string, subtitle: string, color: string, long = false): void {
    const life = long ? 4.5 : 2.6;
    this.banners.push({ title, subtitle, color, life, max: life });
  }

  glitch(key: string): void {
    if (!this.reduced) this.glitches.set(key, 0.6);
  }

  isGlitching(key: string): boolean {
    return this.glitches.has(key);
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt * 1.3;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const r of this.rings) {
      r.radius += dt * 45;
      r.life -= dt * 1.1;
    }
    this.rings = this.rings.filter((r) => r.life > 0);

    for (const b of this.banners) b.life -= dt;
    this.banners = this.banners.filter((b) => b.life > 0);

    for (const [key, left] of this.glitches) {
      if (left - dt <= 0) this.glitches.delete(key);
      else this.glitches.set(key, left - dt);
    }
  }

  /** Rings and particles (drawn inside the camera transform). */
  drawWorld(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.shield ? 4 : 2;
      ctx.beginPath();
      if (r.shield) ctx.arc(r.x, r.y, r.radius + 6, -2.4, -0.7);
      else ctx.arc(r.x, r.y, r.radius, 0, 7);
      ctx.stroke();
      if (r.label) {
        ctx.fillStyle = r.color === '#F87171' ? '#FCA5A5' : r.color;
        ctx.font = '600 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(r.label, r.x, r.y - 24 - (1 - r.life) * 12);
      }
    }
    ctx.globalAlpha = 1;

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  /** The newest banner, in the middle of the stage, with a short cyan/pink glitch at the start. */
  drawBanner(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const b = this.banners[this.banners.length - 1];
    if (!b) return;
    const alpha = Math.min(1, b.life * 2, (b.max - b.life) * 4);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(7,11,16,.86)';
    ctx.fillRect(0, height / 2 - 50, width, 100);
    ctx.fillStyle = b.color;
    ctx.fillRect(0, height / 2 - 50, width, 3);
    ctx.fillRect(0, height / 2 + 47, width, 3);

    // Long titles shrink to fit narrow (phone) stages instead of being cut off at the edges.
    const room = width - 32;
    ctx.font = `700 ${width < 500 ? 22 : 30}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'center';
    const titleSize = fitSize(
      ctx,
      b.title,
      width < 500 ? 22 : 30,
      room,
      (px) => `700 ${px}px "Chakra Petch", sans-serif`,
    );
    ctx.font = `700 ${titleSize}px "Chakra Petch", sans-serif`;
    const age = b.max - b.life;
    if (age < 0.4 && !this.reduced) {
      const jitter = (0.4 - age) * 10;
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillStyle = '#22D3EE';
      ctx.fillText(b.title, width / 2 - jitter, height / 2 + 4);
      ctx.fillStyle = '#F472B6';
      ctx.fillText(b.title, width / 2 + jitter, height / 2 + 4);
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = b.color;
    ctx.fillText(b.title, width / 2, height / 2 + 4);
    ctx.fillStyle = '#B8C3CE';
    const subtitleSize = fitSize(ctx, b.subtitle, 13, room, (px) => `${px}px Inter, sans-serif`);
    ctx.font = `${subtitleSize}px Inter, sans-serif`;
    ctx.fillText(b.subtitle, width / 2, height / 2 + 30);
    ctx.globalAlpha = 1;
  }
}

/** The largest font size (up to `size`) at which `text` fits in `room` pixels (never below 9). */
export function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  room: number,
  font: (px: number) => string,
): number {
  ctx.font = font(size);
  const width = ctx.measureText(text).width;
  if (width <= room) return size;
  return Math.max(9, Math.floor((size * room) / width));
}
