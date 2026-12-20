// App entry point: creates the simulation engine, the stage and the UI panels, then runs the loop.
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
import type { EventType } from './sim/events';
import { Rng } from './sim/rng';
import { Champions } from './ui/champions';
import { CommandChannel } from './ui/commandChannel';
import { Commentary } from './ui/commentary';
import { Controls, SPEEDS } from './ui/controls';
import { byId } from './ui/dom';
import { Highlights } from './ui/highlights';
import { Intro } from './ui/intro';
import { renderLegend } from './ui/legend';
import { Scoreboard } from './ui/scoreboard';
import { WarRooms } from './ui/warRooms';

const MAX_STEPS_PER_FRAME = 40;
const MAX_FRAME_SECONDS = 0.05;
/** How often the DOM panels refresh (seconds of real time). */
const PANEL_REFRESH_SECONDS = 0.25;
/** "Step" runs the sim until one of these happens (or this many sim seconds pass). */
const MAX_STEP_SECONDS = 10;
const COMPANION_EVENTS = new Set<EventType>([
  'thought',
  'doctrineChosen',
  'attackResolved',
  'intelShared',
  'predictionResolved',
]);

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  let seed = Number(params.get('seed')) || randomSeed();
  let speed = SPEEDS.includes(Number(params.get('speed'))) ? Number(params.get('speed')) : 1;
  let running = false;
  let started = false;
  let sound = false; // the sound engine arrives in Phase 5; the toggle and its state are ready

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

  // ---- Panels -----------------------------------------------------------------------------------
  const commentary = new Commentary(
    byId('casters'),
    byId('lower'),
    byId('liveRegion'),
    engine,
    new Rng(seed ^ 0x9e3779b9),
  );
  const commandChannel = new CommandChannel(byId('cmd'), engine);
  const highlights = new Highlights(byId('hls'), engine);
  const champions = new Champions(byId('champs'), engine);
  const warRooms = new WarRooms(byId('warRooms'));
  const scoreboard = new Scoreboard(
    byId('scoreboard'),
    { match: byId('matchLabel'), clock: byId('clock'), prediction: byId('predTxt') },
    engine,
    (id) => {
      engine.predict(id);
      scoreboard.update();
    },
  );
  renderLegend(byId('legend'));

  const refreshPanels = (): void => {
    scoreboard.update();
    warRooms.update(engine.state);
  };

  // ---- Controls ---------------------------------------------------------------------------------
  const startWar = (): void => {
    if (started) return;
    started = true;
    running = true;
    scoreboard.setStarted(true);
    intro.hide();
    controls.setRunning(true);
    engine.begin();
    refreshPanels();
  };

  const controls: Controls = new Controls(byId('controls'), {
    togglePlay: () => {
      if (!started) return startWar();
      running = !running;
      controls.setRunning(running);
    },
    setSpeed: (value) => {
      speed = value;
      controls.setSpeed(value);
    },
    toggleSound: () => {
      sound = !sound;
      controls.setSound(sound);
    },
    newSeason: () => {
      seed = randomSeed();
      engine.reset(seed);
      stage.reset();
      commentary.reset();
      commandChannel.reset();
      highlights.reset();
      champions.render();
      scoreboard.momentum.reset();
      if (started) engine.begin();
      refreshPanels();
    },
    step: () => {
      if (!started) return;
      // Pause, then run the sim until the next notable event.
      running = false;
      controls.setRunning(false);
      let sawEvent = false;
      const stop = engine.bus.onAny((e) => {
        if (!COMPANION_EVENTS.has(e.type)) sawEvent = true;
      });
      let seconds = 0;
      while (!sawEvent && seconds < MAX_STEP_SECONDS) {
        engine.step();
        seconds += engine.cfg.fixedDt;
      }
      stop();
      stage.advance(0.2);
      scoreboard.momentum.decay(seconds);
      refreshPanels();
    },
  });
  controls.setSpeed(speed);
  controls.setSound(sound);
  controls.setRunning(false);
  const intro = new Intro(byId('stageBox'), startWar);
  refreshPanels();

  // ---- Main loop --------------------------------------------------------------------------------
  const dt = engine.cfg.fixedDt;
  let budget = 0;
  let last = performance.now();
  let refreshTimer = 0;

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
    scoreboard.momentum.decay(simSeconds);
    stage.draw(now / 1000);

    refreshTimer += real;
    if (refreshTimer > PANEL_REFRESH_SECONDS) {
      refreshTimer = 0;
      refreshPanels();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
