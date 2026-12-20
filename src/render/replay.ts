// The kill chain replay: after a match is won, dim the stage and trace the winner's path
// step by step, ending at the crown jewels. (Phase 5 adds the Skip button and polish.)

import { nationDef } from '../sim/config';
import { NODES } from '../sim/data/network';
import { TECHNIQUES } from '../sim/data/techniques';
import type { MatchResult } from '../sim/types';
import type { Layout } from './layout';

/** Seconds after the win before the replay starts, and the delay between steps. */
export const REPLAY_START = 1.6;
const STEP_START = 1.8;
const STEP_EVERY = 0.55;

/** True once the replay overlay is visible. */
export function replayVisible(elapsed: number): boolean {
  return elapsed > REPLAY_START;
}

export function drawReplay(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  result: MatchResult,
  elapsed: number,
  showMitre = true,
): void {
  const { width, height } = layout;
  const color = nationDef(result.winner).color;
  ctx.globalAlpha = Math.min(1, (elapsed - REPLAY_START) * 2) * 0.72;
  ctx.fillStyle = '#070B10';
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  const visible = result.steps.filter((_, i) => elapsed - STEP_START >= i * STEP_EVERY);
  let previous = layout.entryPoint(result.loser);
  visible.forEach((step, i) => {
    const p = layout.nodePos(result.loser, step.node);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#070B10';
    ctx.font = '700 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), p.x, p.y + 4);
    previous = p;
  });

  ctx.fillStyle = '#E8EDF2';
  ctx.font = '700 16px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Kill chain replay', 16, 28);
  ctx.font = '13px Inter, sans-serif';
  visible.forEach((step, i) => {
    const last = i === result.steps.length - 1;
    ctx.fillStyle = last ? color : '#B8C3CE';
    const tech = TECHNIQUES[step.tech];
    ctx.fillText(
      `${i + 1}. ${NODES[step.node].name} · ${tech.name}${showMitre ? ` (${tech.mitre})` : ''}`,
      16,
      50 + i * 19,
    );
  });
}
