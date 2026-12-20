// App entry point: creates the simulation engine and the stage, then runs the main loop.
//
// The loop gives the sim a whole number of FIXED steps each frame (see engine.ts). The speed
// control and slow motion only change how many steps run per frame, never the step size.

import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/panels.css';
import './styles/phone.css';

import { Stage } from './render/stage';
import { Engine } from './sim/engine';

const MAX_STEPS_PER_FRAME = 40;
const MAX_FRAME_SECONDS = 0.05;

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed')) || Math.floor(Math.random() * 2 ** 31);
  let speed = Number(params.get('speed')) || 1;
  let running = true;

  // Canvas text needs the fonts to be loaded before the first frame.
  try {
    await Promise.all([
      document.fonts.load('700 16px "Chakra Petch"'),
      document.fonts.load('600 13px "Chakra Petch"'),
      document.fonts.load('400 12px Inter'),
      document.fonts.load('600 10px Inter'),
    ]);
  } catch {
    // Fonts are cosmetic: carry on with fallbacks.
  }

  const engine = new Engine({ seed });
  const stage = new Stage(byId('stage'), byId('timeline'), engine);
  stage.setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  engine.begin();

  const playButton = byId<HTMLButtonElement>('play');
  const speedSelect = byId<HTMLSelectElement>('speed');
  speedSelect.value = String(speed);
  if (speedSelect.value !== String(speed)) speedSelect.value = '1';
  playButton.onclick = (): void => {
    running = !running;
    playButton.textContent = running ? 'Pause' : 'Play';
    playButton.setAttribute('aria-label', running ? 'Pause' : 'Play');
  };
  speedSelect.onchange = (): void => {
    speed = Number(speedSelect.value);
  };

  const matchLabel = byId('matchLabel');
  const clockLabel = byId('clock');
  let labelTimer = 0;
  let budget = 0;
  let last = performance.now();
  const dt = engine.cfg.fixedDt;

  function frame(now: number): void {
    const real = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
    last = now;

    let simSeconds = 0;
    if (running && !document.hidden) {
      budget += real * speed * stage.camera.slow;
      let steps = 0;
      while (budget >= dt && steps < MAX_STEPS_PER_FRAME) {
        engine.step();
        budget -= dt;
        steps += 1;
        simSeconds += dt;
      }
      if (steps === MAX_STEPS_PER_FRAME) budget = 0;
    }
    stage.advance(simSeconds);
    stage.draw(now / 1000);

    labelTimer += real;
    if (labelTimer > 0.25) {
      labelTimer = 0;
      const s = engine.state;
      matchLabel.textContent = `Season ${s.season} · Match ${s.match} of ${engine.cfg.seasonLength}`;
      const minutes = Math.floor(s.clock / 60);
      const seconds = Math.floor(s.clock % 60);
      clockLabel.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
