// Draws the training curve as a small SVG (no chart library): validation win rate of the average
// agent against two Rookies, by generation, with the "no skill" line (33%) and the 60% target.
//   npx tsx training/chart.ts   (reads docs/training-curve.json, writes docs/media/training-curve.svg)

import { readFileSync, writeFileSync } from 'node:fs';

export interface ChartPoint {
  generation: number;
  /** null (or NaN) on generations where no validation was run. */
  validation: number | null;
}

export function curveToSvg(
  points: ChartPoint[],
  title = 'Veteran training: win rate vs two Rookies',
): string {
  const W = 720;
  const H = 360;
  const m = { left: 56, right: 20, top: 44, bottom: 44 };
  const measured = points.filter(
    (p) => typeof p.validation === 'number' && Number.isFinite(p.validation),
  );
  const maxGen = Math.max(1, ...points.map((p) => p.generation));
  const lo = 0.2;
  const hi = 0.7;
  const x = (g: number): number => m.left + (g / maxGen) * (W - m.left - m.right);
  const y = (rate: number): number =>
    H - m.bottom - ((rate - lo) / (hi - lo)) * (H - m.top - m.bottom);
  const ticks = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7];
  const line = measured
    .map((p) => `${x(p.generation).toFixed(1)},${y(p.validation as number).toFixed(1)}`)
    .join(' ');
  const last = measured[measured.length - 1];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${title}">
  <rect width="${W}" height="${H}" fill="#0F151C"/>
  <text x="${m.left}" y="26" fill="#E8EDF2" font-family="sans-serif" font-size="16" font-weight="600">${title}</text>
${ticks
  .map(
    (t) =>
      `  <line x1="${m.left}" x2="${W - m.right}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="#243040"/>\n  <text x="${m.left - 8}" y="${(y(t) + 4).toFixed(1)}" fill="#B8C3CE" font-family="sans-serif" font-size="12" text-anchor="end">${Math.round(t * 100)}%</text>`,
  )
  .join('\n')}
  <line x1="${m.left}" x2="${W - m.right}" y1="${y(1 / 3).toFixed(1)}" y2="${y(1 / 3).toFixed(1)}" stroke="#8A97A5" stroke-dasharray="6 4"/>
  <text x="${W - m.right}" y="${(y(1 / 3) - 6).toFixed(1)}" fill="#B8C3CE" font-family="sans-serif" font-size="12" text-anchor="end">no skill (33%)</text>
  <line x1="${m.left}" x2="${W - m.right}" y1="${y(0.6).toFixed(1)}" y2="${y(0.6).toFixed(1)}" stroke="#4ADE80" stroke-dasharray="6 4"/>
  <text x="${W - m.right}" y="${(y(0.6) - 6).toFixed(1)}" fill="#4ADE80" font-family="sans-serif" font-size="12" text-anchor="end">target (60%)</text>
  <polyline fill="none" stroke="#22D3EE" stroke-width="2.5" points="${line}"/>
${measured.map((p) => `  <circle cx="${x(p.generation).toFixed(1)}" cy="${y(p.validation as number).toFixed(1)}" r="3" fill="#22D3EE"/>`).join('\n')}
${last ? `  <text x="${(x(last.generation) - 6).toFixed(1)}" y="${(y(last.validation as number) - 10).toFixed(1)}" fill="#22D3EE" font-family="sans-serif" font-size="12" text-anchor="end">${((last.validation as number) * 100).toFixed(1)}%</text>` : ''}
  <text x="${(m.left + (W - m.left - m.right) / 2).toFixed(1)}" y="${H - 10}" fill="#B8C3CE" font-family="sans-serif" font-size="12" text-anchor="middle">generation</text>
  <text x="${m.left}" y="${H - m.bottom + 18}" fill="#B8C3CE" font-family="sans-serif" font-size="12">0</text>
  <text x="${W - m.right}" y="${H - m.bottom + 18}" fill="#B8C3CE" font-family="sans-serif" font-size="12" text-anchor="end">${maxGen}</text>
</svg>
`;
}

if (process.argv[1]?.endsWith('chart.ts')) {
  const curve = JSON.parse(
    readFileSync(new URL('../docs/training-curve.json', import.meta.url), 'utf8'),
  ) as ChartPoint[];
  const out = new URL('../docs/media/training-curve.svg', import.meta.url).pathname;
  writeFileSync(out, curveToSvg(curve));
  console.log(`Wrote ${out}`);
}
