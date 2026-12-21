// Records the README GIF: plays a seeded match in the built site, copies the stage canvas each frame,
// and writes docs/media/demo.gif with a small GIF encoder (no extra dependencies).
//
// Usage:  npm run build && npx vite preview --port 4398 --strictPort &
//         npx tsx training/record-gif.ts [seconds=16] [width=640] [speed=2] [seed=6]
//
// Mentor note: a GIF is a list of frames that use one shared palette of at most 256 colors.
// Steps: (1) pick 255 good colors from the frames ("median cut"), (2) replace every pixel with
// its nearest palette color, (3) for each frame store only the rectangle that changed since the
// previous frame (unchanged pixels are marked transparent), (4) compress with LZW.

import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const SECONDS = Number(process.argv[2] ?? 16);
const WIDTH = Number(process.argv[3] ?? 640);
const SPEED = Number(process.argv[4] ?? 2);
const SEED = Number(process.argv[5] ?? 6);
const MIN_FRAME_MS = 80;
const PAGE_URL = `http://127.0.0.1:4398/cyber-war-arena/?seed=${SEED}&speed=${SPEED}`;
const OUT = new URL('../docs/media/demo.gif', import.meta.url).pathname;

interface Frame {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  /** How long this frame was on screen, in milliseconds. */
  ms: number;
}

// ---- Capture -------------------------------------------------------------------------------------

async function capture(): Promise<Frame[]> {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(PAGE_URL);
  await page.getByRole('button', { name: 'Start the war' }).click();

  const frames: Frame[] = [];
  const started = Date.now();
  let last = started;
  while (Date.now() - started < SECONDS * 1000) {
    // About 12 frames per second keeps the file small and still looks smooth.
    const wait = MIN_FRAME_MS - (Date.now() - last);
    if (frames.length > 0 && wait > 0) await page.waitForTimeout(wait);
    // Copy the stage canvas into a small canvas inside the page (the stage draws everything,
    // including banners and the kill chain replay, on this one canvas). Much faster than a
    // screenshot, so the GIF gets a smooth frame rate.
    const raw = await page.evaluate((targetWidth) => {
      const source = document.getElementById('stage') as HTMLCanvasElement;
      const height = Math.round((source.height * targetWidth) / source.width);
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = height;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(source, 0, 0, targetWidth, height);
      const pixels = ctx.getImageData(0, 0, targetWidth, height).data;
      let binary = '';
      for (let i = 0; i < pixels.length; i += 0x8000) {
        binary += String.fromCharCode(...pixels.subarray(i, i + 0x8000));
      }
      return { b64: btoa(binary), width: targetWidth, height };
    }, WIDTH);
    const now = Date.now();
    const rgba = new Uint8ClampedArray(Buffer.from(raw.b64, 'base64'));
    // The previous frame was visible until this one was taken.
    if (frames.length > 0) (frames[frames.length - 1] as Frame).ms = now - last;
    last = now;
    frames.push({ rgba, width: raw.width, height: raw.height, ms: 100 });
  }
  await browser.close();
  return frames;
}

// ---- Palette (median cut) ------------------------------------------------------------------------

type Color = [number, number, number];

function medianCut(samples: Color[], colors: number): Color[] {
  let boxes: Color[][] = [samples];
  while (boxes.length < colors) {
    // Split the box with the widest color range.
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      for (let channel = 0; channel < 3; channel++) {
        let lo = 255;
        let hi = 0;
        for (const c of box) {
          const v = c[channel] as number;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        const range = (hi - lo) * (box.length > 64 ? 1 : 0.5);
        if (range > bestRange) {
          bestRange = range;
          best = index;
          bestChannel = channel;
        }
      }
    });
    if (best < 0) break;
    const box = (boxes[best] as Color[])
      .slice()
      .sort((a, b) => (a[bestChannel] as number) - (b[bestChannel] as number));
    const middle = box.length >> 1;
    boxes = [
      ...boxes.slice(0, best),
      box.slice(0, middle),
      box.slice(middle),
      ...boxes.slice(best + 1),
    ];
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    for (const c of box) for (let i = 0; i < 3; i++) sum[i] = (sum[i] as number) + (c[i] as number);
    return sum.map((v) => Math.round(v / Math.max(1, box.length))) as Color;
  });
}

function buildPalette(frames: Frame[]): Color[] {
  const samples: Color[] = [];
  const stride = Math.max(1, Math.floor(frames.length / 20));
  for (let f = 0; f < frames.length; f += stride) {
    const { rgba } = frames[f] as Frame;
    for (let i = 0; i < rgba.length; i += 4 * 7) {
      samples.push([rgba[i] as number, rgba[i + 1] as number, rgba[i + 2] as number]);
    }
  }
  return medianCut(samples, 255);
}

/** Replace each pixel with its nearest palette index (cached by a 5-bit-per-channel key). */
function quantize(frame: Frame, palette: Color[], cache: Map<number, number>): Uint8Array {
  const out = new Uint8Array(frame.width * frame.height);
  for (let p = 0, i = 0; p < out.length; p++, i += 4) {
    const r = frame.rgba[i] as number;
    const g = frame.rgba[i + 1] as number;
    const b = frame.rgba[i + 2] as number;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let index = cache.get(key);
    if (index === undefined) {
      let bestDistance = Infinity;
      index = 0;
      for (let c = 0; c < palette.length; c++) {
        const [pr, pg, pb] = palette[c] as Color;
        const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
        if (d < bestDistance) {
          bestDistance = d;
          index = c;
        }
      }
      cache.set(key, index);
    }
    out[p] = index;
  }
  return out;
}

// ---- LZW and GIF writing -------------------------------------------------------------------------

function lzw(indices: Uint8Array): number[] {
  const minCodeSize = 8;
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  const bytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  const write = (code: number): void => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 255);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };
  let table = new Map<number, number>();
  let next = end + 1;
  write(clear);
  let prefix = indices[0] as number;
  for (let i = 1; i < indices.length; i++) {
    const byte = indices[i] as number;
    const key = (prefix << 8) | byte;
    const found = table.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    write(prefix);
    if (next < 4096) {
      table.set(key, next++);
      if (next - 1 === 1 << codeSize && codeSize < 12) codeSize++;
    } else {
      write(clear);
      table = new Map();
      next = end + 1;
      codeSize = minCodeSize + 1;
    }
    prefix = byte;
  }
  write(prefix);
  write(end);
  if (bitCount > 0) bytes.push(bitBuffer & 255);
  return bytes;
}

function subBlocks(data: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.slice(i, i + 255);
    out.push(chunk.length, ...chunk);
  }
  out.push(0);
  return out;
}

const u16 = (n: number): number[] => [n & 255, (n >> 8) & 255];

function encodeGif(frames: Frame[]): Buffer {
  const palette = buildPalette(frames);
  const TRANSPARENT = 255;
  const { width, height } = frames[0] as Frame;
  const table: number[] = [];
  for (let i = 0; i < 256; i++) table.push(...((palette[i] ?? [0, 0, 0]) as Color));

  const out: number[] = [
    ...Buffer.from('GIF89a'),
    ...u16(width),
    ...u16(height),
    0xf7,
    0,
    0,
    ...table,
  ];
  // Loop forever.
  out.push(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);

  const cache = new Map<number, number>();
  let previous: Uint8Array | null = null;
  for (const frame of frames) {
    const current = quantize(frame, palette, cache);
    // Bounding box of everything that changed since the previous frame.
    let x0 = width,
      y0 = height,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (previous === null || current[i] !== previous[i]) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) {
      x0 = 0;
      y0 = 0;
      x1 = 0;
      y1 = 0; // nothing changed: a 1-pixel transparent patch keeps the delay
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const patch = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y0 + y) * width + (x0 + x);
        patch[y * w + x] =
          previous !== null && current[i] === previous[i] ? TRANSPARENT : (current[i] as number);
      }
    }
    const delay = Math.max(2, Math.round(frame.ms / 10));
    // Graphic control: leave in place (disposal 1), transparency on.
    out.push(0x21, 0xf9, 4, (1 << 2) | 1, ...u16(delay), TRANSPARENT, 0);
    out.push(0x2c, ...u16(x0), ...u16(y0), ...u16(w), ...u16(h), 0, 8);
    for (const byte of subBlocks(lzw(patch))) out.push(byte);
    previous = current;
  }
  out.push(0x3b);
  return Buffer.from(out);
}

// ---- Main ----------------------------------------------------------------------------------------

const frames = await capture();
const seconds = frames.reduce((sum, f) => sum + f.ms, 0) / 1000;
console.log(
  `Captured ${frames.length} frames (${seconds.toFixed(1)} s, ${(frames.length / seconds).toFixed(1)} fps).`,
);
const gif = encodeGif(frames);
writeFileSync(OUT, gif);
console.log(
  `Wrote ${OUT}: ${(gif.length / 1024 / 1024).toFixed(2)} MB, ${frames[0]?.width}x${frames[0]?.height}.`,
);
