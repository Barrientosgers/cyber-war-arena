// The match timeline strip under the stage: one colored tick per notable event, taller for big ones.

export const TIMELINE_HEIGHT = 34;

interface Tick {
  time: number;
  color: string;
  big: boolean;
}

export class Timeline {
  private ticks: Tick[] = [];

  clear(): void {
    this.ticks = [];
  }

  add(time: number, color: string, big = false): void {
    this.ticks.push({ time, color, big });
  }

  draw(ctx: CanvasRenderingContext2D, width: number, clock: number): void {
    ctx.clearRect(0, 0, width, TIMELINE_HEIGHT);
    ctx.fillStyle = '#0A0F15';
    ctx.fillRect(0, 0, width, TIMELINE_HEIGHT);

    // The strip covers at least 60 seconds and grows as the match runs long.
    const span = Math.max(60, clock + 5);
    ctx.fillStyle = '#6B7886';
    ctx.font = '11px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Match timeline', 10, 21);

    const x0 = 110;
    const w = width - x0 - 12;
    ctx.strokeStyle = '#243040';
    ctx.beginPath();
    ctx.moveTo(x0, 17);
    ctx.lineTo(x0 + w, 17);
    ctx.stroke();

    for (const tick of this.ticks) {
      const x = x0 + (w * tick.time) / span;
      ctx.fillStyle = tick.color;
      ctx.fillRect(x - 1, tick.big ? 5 : 10, tick.big ? 3 : 2, tick.big ? 24 : 14);
    }

    ctx.fillStyle = '#E8EDF2';
    ctx.beginPath();
    ctx.arc(x0 + (w * clock) / span, 17, 3.5, 0, 7);
    ctx.fill();
  }
}
