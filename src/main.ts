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

import { Sound } from './audio/sound';
import { allVeterans } from './sim/agents';
import type { AgentMode, VeteranModel } from './sim/agents';
import { checkOllama, isLocalHost, OllamaNarrator } from './narration/ollama';
import { Stage } from './render/stage';
import { Engine } from './sim/engine';
import type { EventType } from './sim/events';
import type { NationId } from './sim/types';
import { Rng } from './sim/rng';
import { loadVeteranModel } from './storage/model';
import { clearGame, loadGame, loadPrefs, saveGame } from './storage/save';
import { applyEvent, clearStats, loadStats, recordDoctrines, saveStats } from './storage/stats';
import { Champions } from './ui/champions';
import { ChampionScreen } from './ui/championScreen';
import { CommandChannel } from './ui/commandChannel';
import { Commentary } from './ui/commentary';
import { Controls, SPEEDS } from './ui/controls';
import { byId } from './ui/dom';
import { Highlights } from './ui/highlights';
import { Intro } from './ui/intro';
import { renderLearn } from './ui/learn';
import { renderLegend } from './ui/legend';
import { MatchRecorder, ReportDialog } from './ui/report';
import { ReplaySkip } from './ui/replaySkip';
import { Scoreboard } from './ui/scoreboard';
import { SettingsDialog } from './ui/settings';
import { renderStats } from './ui/stats';
import { describeStage } from './ui/stageDescription';
import { Views } from './ui/views';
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

/** How often (real seconds) a running game is saved, besides saving at every match start. */
const AUTOSAVE_SECONDS = 10;

/** While the intro is showing the stage is drawn at a low rate (milliseconds between frames). */
const IDLE_DRAW_MS = 120;

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  // A shared link with ?seed= is a fixed, repeatable run: it neither loads nor overwrites the
  // viewer's own saved season.
  // A link that asks for a different agent mode than the viewer's saved game is also a fresh run:
  // the saved Rookie season is not turned into a Veteran one (or the other way round).
  const storedPrefs = loadPrefs();
  const agentParam = params.get('agents');
  const requestedMode: AgentMode | null =
    agentParam === 'veteran' ? 'veteran' : agentParam === 'rookie' ? 'rookie' : null;
  const fixedSeed =
    params.has('seed') || (requestedMode !== null && requestedMode !== storedPrefs.agents);
  const saved = fixedSeed ? null : loadGame();
  const prefs = saved?.prefs ?? storedPrefs;
  let agentMode: AgentMode = requestedMode ?? prefs.agents;
  /** The trained Veteran numbers, loaded only when Veteran mode is on. */
  let veteran: VeteranModel | null = null;
  let agentNotice = '';
  if (agentMode === 'veteran') {
    veteran = await loadVeteranModel();
    if (!veteran) {
      agentMode = 'rookie';
      agentNotice = 'The Veteran model could not be loaded, so the nations are Rookies.';
    }
  }
  const agentSetup = (): ReturnType<typeof allVeterans> =>
    agentMode === 'veteran' && veteran ? allVeterans(veteran.params) : {};
  let seed = Number(params.get('seed')) || saved?.state.seed || randomSeed();
  let speed = SPEEDS.includes(Number(params.get('speed')))
    ? Number(params.get('speed'))
    : prefs.speed;
  let running = false;
  let started = false;
  // Settings the viewer can change (saved together with the game).
  let volume = prefs.volume;
  let reducedEffects = prefs.reducedEffects;
  let showMitre = prefs.showMitre;
  /** Set while "Reset everything" is wiping storage, so nothing saves over the wipe. */
  let resetting = false;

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

  const engine = saved
    ? new Engine({ state: saved.state, agents: agentSetup() })
    : new Engine({ seed, agents: agentSetup() });
  const sound = new Sound(engine);
  sound.setVolume(volume);
  const stage = new Stage(byId('stage'), byId('timeline'), engine);
  // Reduced effects follow the system "reduce motion" setting (even when it changes while the page
  // is open), or the viewer's own Settings switch.
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyReduced = (): void => stage.setReduced(reducedQuery.matches || reducedEffects);
  applyReduced();
  reducedQuery.addEventListener('change', applyReduced);
  stage.showMitre = showMitre;

  // ---- Panels -----------------------------------------------------------------------------------
  const commentary = new Commentary(
    byId('casters'),
    byId('lower'),
    byId('liveRegion'),
    engine,
    new Rng(seed ^ 0x9e3779b9),
  );
  const commandChannel = new CommandChannel(byId('cmd'), engine);
  // Optional local AI narrator: only offered when the page is served from this computer. It only
  // adds text (never touches the simulation) and does nothing if Ollama is unreachable.
  const ollamaOffered = isLocalHost(location.hostname);
  let ollamaOn = ollamaOffered && prefs.ollama;
  const narrator = new OllamaNarrator({
    speech: (nation, text) => commandChannel.add(nation, text),
    recap: (text) => commentary.say({ who: 'rex', text }),
  });
  narrator.enabled = ollamaOn;
  engine.bus.onAny((event) => narrator.handle(event));
  const recorder = new MatchRecorder(engine);
  const stats = loadStats();
  engine.bus.onAny((event) => {
    applyEvent(stats, event);
    if (event.type === 'matchWon' || event.type === 'seasonWon') persistStats();
  });
  recorder.onReport((report) => recordDoctrines(stats, report.doctrines, report.winner));
  const reportDialog = new ReportDialog(() => {
    // Closing a report resumes the war if it was running when the report was opened.
    if (resumeAfterModal) {
      resumeAfterModal = false;
      running = true;
      controls.setRunning(true);
    }
  });
  reportDialog.setShowMitre(showMitre);
  /** True when a report or page paused a running war, so closing it can resume the war. */
  let resumeAfterModal = false;
  const pauseForModal = (): void => {
    if (running) {
      resumeAfterModal = true;
      running = false;
      controls.setRunning(false);
    }
  };
  const openReport = (id: number): void => {
    const report = recorder.get(id);
    if (!report) return;
    pauseForModal();
    reportDialog.open(report);
  };
  const highlights = new Highlights(
    byId('hls'),
    engine,
    () => recorder.reports[0]?.id ?? null,
    openReport,
  );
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
    (id) => setFollowing(following === id ? null : id),
  );
  /** Spotlight mode: follow one nation (camera and command channel focus on it). Not saved. */
  let following: NationId | null = null;
  function setFollowing(id: NationId | null): void {
    following = id;
    stage.spotlight = id;
    commandChannel.setFollowing(id);
    scoreboard.setFollowing(id);
  }
  renderLegend(byId('legend'));
  const championScreen = new ChampionScreen(byId('stageBox'), engine, () => engine.skipChampion());
  const replaySkip = new ReplaySkip(
    byId('stageBox'),
    () => engine.skipIntermission(),
    () => {
      const latest = recorder.reports[0];
      if (latest) openReport(latest.id);
    },
  );

  /** Save the game and the viewer's preferences (not for fixed-seed links, or before the start). */
  const persist = (): void => {
    if (fixedSeed || !started || resetting) return;
    saveGame(engine.state, {
      speed,
      sound: sound.enabled,
      volume,
      reducedEffects,
      showMitre,
      agents: agentMode,
      ollama: ollamaOn,
    });
  };
  /** Statistics are saved at the end of each match (not for fixed-seed links). */
  function persistStats(): void {
    if (!fixedSeed && !resetting) saveStats(stats);
  }
  engine.bus.onAny((event) => {
    if (event.type === 'matchStarted') persist();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persist();
  });
  window.addEventListener('pagehide', () => {
    persist();
    persistStats();
  });

  const stageCanvas = byId('stage');
  let stageText = '';
  const refreshPanels = (): void => {
    const text = describeStage(engine.state);
    if (text !== stageText) {
      stageText = text;
      stageCanvas.setAttribute('aria-label', text);
    }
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
    // The browser only allows sound after a click, so a saved "sound on" is applied here.
    if (prefs.sound) {
      sound.setEnabled(true);
      controls.setSound(true);
    }
    // A restored game is already part-way through a match: only announce a match that is starting.
    if (!saved || engine.state.phase === 'playing') engine.begin();
    const champion = engine.state.champions[0];
    if (saved && engine.state.phase === 'champion' && champion) championScreen.show(champion);
    refreshPanels();
  };

  /** Start a brand-new game with this seed (used by "New season" and by the Settings seed box). */
  const startSeason = (newSeed: number): void => {
    seed = newSeed;
    if (!fixedSeed) clearGame();
    engine.reset(seed);
    championScreen.hide();
    stage.reset();
    commentary.reset();
    commandChannel.reset();
    highlights.reset();
    recorder.reset();
    champions.render();
    scoreboard.momentum.reset();
    if (started) engine.begin();
    refreshPanels();
  };

  // ---- Settings ---------------------------------------------------------------------------------
  const settingsValues = () => ({
    seed: engine.state.seed,
    speed,
    volume,
    reducedEffects,
    showMitre,
    agents: agentMode,
    ollama: ollamaOn,
  });
  const settings = new SettingsDialog({
    applySeed: (value) => startSeason(value),
    setSpeed: (value) => {
      speed = value;
      controls.setSpeed(value);
      persist();
    },
    setVolume: (value) => {
      volume = value;
      sound.setVolume(value);
      persist();
    },
    setReducedEffects: (on) => {
      reducedEffects = on;
      applyReduced();
      persist();
    },
    setShowMitre: (on) => {
      showMitre = on;
      stage.showMitre = on;
      commentary.showMitre = on;
      reportDialog.setShowMitre(on);
      persist();
    },
    setAgentMode: async (mode) => {
      if (mode === 'veteran') {
        veteran ??= await loadVeteranModel();
        if (!veteran) return 'The Veteran model could not be loaded. Staying with Rookies.';
      }
      agentMode = mode;
      engine.setAgents(agentSetup());
      // Same seed, different agents: a handy way to compare Rookies and Veterans.
      startSeason(engine.state.seed);
      updateAgentTag();
      persist();
      return null;
    },
    ollamaOffered,
    setOllama: async (on) => {
      if (on) {
        const problem = await checkOllama();
        if (problem) return problem;
      }
      ollamaOn = on;
      narrator.enabled = on;
      persist();
      return null;
    },
    shareLink: () => {
      const link = new URL(location.href);
      link.search = `?seed=${engine.state.seed}&speed=${speed}${agentMode === 'veteran' ? '&agents=veteran' : ''}`;
      link.hash = '';
      return link.toString();
    },
    resetEverything: () => {
      resetting = true;
      clearGame();
      clearStats();
      location.assign(location.pathname);
    },
  });
  commentary.showMitre = showMitre;
  const agentTag = byId('agentTag');
  function updateAgentTag(): void {
    agentTag.textContent = agentNotice || (agentMode === 'veteran' ? 'Veteran agents' : '');
    agentNotice = '';
  }
  updateAgentTag();
  const openSettings = (): void => settings.open(settingsValues());

  const controls: Controls = new Controls(byId('controls'), {
    togglePlay: () => {
      if (views.open) return;
      if (!started) return startWar();
      running = !running;
      controls.setRunning(running);
    },
    setSpeed: (value) => {
      speed = value;
      controls.setSpeed(value);
      persist();
    },
    toggleSound: () => {
      sound.setEnabled(!sound.enabled);
      controls.setSound(sound.enabled);
      persist();
    },
    newSeason: () => startSeason(randomSeed()),
    openSettings: () => openSettings(),
    step: () => {
      if (!started || views.open) return;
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
  controls.setSound(false);
  controls.setRunning(false);

  // ---- Learn and Stats pages ---------------------------------------------------------------------
  const views = new Views(
    byId('home'),
    byId('view'),
    byId('viewContent'),
    byId('controls'),
    { learn: renderLearn, stats: (root) => renderStats(root, stats) },
    (open) => {
      // The war pauses while a page is open, and carries on when the viewer comes back.
      if (open) pauseForModal();
      else if (resumeAfterModal && !reportDialog.isOpen) {
        resumeAfterModal = false;
        running = true;
        controls.setRunning(true);
      }
    },
  );
  const resumeLabel = saved
    ? `Season ${saved.state.season} · Match ${saved.state.match} of ${engine.cfg.seasonLength}`
    : null;
  const intro = new Intro(byId('stageBox'), startWar, resumeLabel);
  refreshPanels();

  // ---- Main loop --------------------------------------------------------------------------------
  const dt = engine.cfg.fixedDt;
  let budget = 0;
  let last = performance.now();
  let refreshTimer = 0;
  let saveTimer = 0;
  let lastDraw = 0;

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
    // Behind the intro screen nobody can see the animation, so draw it only about 8 times a second.
    if (started || now - lastDraw > IDLE_DRAW_MS) {
      lastDraw = now;
      stage.draw(now / 1000);
    }
    replaySkip.sync(started && stage.replaying);
    championScreen.sync(engine.state.phase);

    saveTimer += running ? real : 0;
    if (saveTimer > AUTOSAVE_SECONDS) {
      saveTimer = 0;
      persist();
    }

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
