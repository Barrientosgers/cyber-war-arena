// The engine: owns the game state and advances it in fixed time steps.
//
// Mentor note on the fixed time step: every call to step() moves the sim forward by exactly
// cfg.fixedDt seconds (1/60 s). The speed control only changes how many steps run per drawn frame,
// never the size of a step. That is why a war plays out identically at 1x and 8x.
//
// The engine has no DOM, canvas or audio code. It reports what happens through `engine.bus`.

import { agentConfig } from './agents';
import type { AgentSetup } from './agents';
import { CONFIG, NATIONS } from './config';
import type { Config } from './config';
import { defend } from './defender';
import { diplomacyTick } from './diplomacy';
import { EventBus } from './events';
import { announceMatch, chooseDoctrines, setPrediction, startNextMatch } from './match';
import { createNation } from './nation';
import { launchAttack } from './planner';
import { resolveAttack } from './resolve';
import { Rng } from './rng';
import type { GameState, NationId, Phase, SimContext } from './types';

export interface EngineOptions {
  seed?: number;
  config?: Config;
  /** Resume from a saved state instead of starting fresh. */
  state?: GameState;
  /** Veteran nations and their parameters. Nations not listed are Rookies. */
  agents?: AgentSetup;
}

/** Build a brand-new game: three untrained nations at season 1, match 1. */
export function createInitialState(
  seed: number,
  cfg: Config,
  rng: Rng,
  agents: AgentSetup = {},
): GameState {
  const state: GameState = {
    seed,
    rngState: rng.state,
    nations: NATIONS.map((def) => createNation(def, cfg, rng, agents[def.id])),
    season: 1,
    match: 1,
    clock: 0,
    phase: 'playing',
    phaseTimer: 0,
    allianceTimer: 0,
    packets: [],
    nextPacketId: 1,
    champions: [],
    lastResult: null,
    prediction: { pick: null, correct: 0, total: 0, streak: 0 },
  };
  return state;
}

export class Engine {
  readonly cfg: Config;
  state: GameState;
  readonly bus: EventBus;
  private rng: Rng;
  private ctx: SimContext;
  private agents: AgentSetup;

  constructor(options: EngineOptions = {}) {
    this.cfg = options.config ?? CONFIG;
    this.agents = options.agents ?? {};
    const seed = options.seed ?? 1;
    this.rng = new Rng(options.state ? options.state.rngState : seed);
    this.state = options.state ?? createInitialState(seed, this.cfg, this.rng, this.agents);
    this.bus = new EventBus(() => ({
      season: this.state.season,
      match: this.state.match,
      time: this.state.clock,
    }));
    this.ctx = this.makeContext();
    // Doctrines for the very first match (state only; announced by begin()).
    if (!options.state) chooseDoctrines(this.ctx);
  }

  /** Change which nations are Veterans. Takes effect from the next reset(), not mid-game. */
  setAgents(agents: AgentSetup): void {
    this.agents = agents;
  }

  /** Start over with a brand-new game (new seed, untrained nations). Call begin() afterwards. */
  reset(seed: number): void {
    this.rng = new Rng(seed);
    this.state = createInitialState(seed, this.cfg, this.rng, this.agents);
    this.ctx = this.makeContext();
    chooseDoctrines(this.ctx);
  }

  /** The context handed to the rule functions: state, dice, config, bus and Veteran configs. */
  private makeContext(): SimContext {
    const agentCfg: NonNullable<SimContext['agentCfg']> = {};
    for (const [id, params] of Object.entries(this.agents)) {
      agentCfg[id as NationId] = agentConfig(this.cfg, params);
    }
    return { state: this.state, rng: this.rng, cfg: this.cfg, agentCfg, bus: this.bus };
  }

  /** Announce the first match (emits events so listeners can show doctrines, intro lines...). */
  begin(): void {
    announceMatch(this.ctx);
  }

  /** Advance the simulation by exactly one fixed step. */
  step(): void {
    const dt = this.cfg.fixedDt;
    const ctx = this.ctx;
    const state = this.state;

    if (state.phase === 'intermission') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) startNextMatch(ctx);
    } else if (state.phase === 'champion') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'playing';
        state.phaseTimer = 0;
      }
    } else {
      state.clock += dt;
      for (const nation of state.nations) {
        if (!nation.busy) {
          nation.cd -= dt;
          if (nation.cd <= 0) launchAttack(ctx, nation);
        }
        nation.dcd -= dt;
        if (nation.dcd <= 0) defend(ctx, nation);
        nation.honey = Math.max(0, nation.honey - dt);
        nation.seg = Math.max(0, nation.seg - dt);
      }
      state.allianceTimer += dt;
      if (state.allianceTimer > this.cfg.diplomacy.checkInterval) {
        state.allianceTimer = 0;
        diplomacyTick(ctx);
      }
    }

    // Attacks in flight advance, and the ones that arrive are resolved.
    for (const packet of state.packets) packet.t += dt / packet.duration;
    const arrived = state.packets.filter((p) => p.t >= 1);
    state.packets = state.packets.filter((p) => p.t < 1);
    for (const packet of arrived) {
      if (state.phase === 'playing') resolveAttack(ctx, packet);
    }
    state.rngState = this.rng.state;
  }

  /** Run steps until `done()` is true or `maxSeconds` of sim time pass. Returns true if done. */
  runUntil(done: () => boolean, maxSeconds: number): boolean {
    const maxSteps = Math.ceil(maxSeconds / this.cfg.fixedDt);
    for (let i = 0; i < maxSteps; i++) {
      if (done()) return true;
      this.step();
    }
    return done();
  }

  /** Run until the current match has a winner (headless use). Returns false if it timed out. */
  runMatch(maxSeconds = 180): boolean {
    return this.runUntil(() => this.state.phase !== 'playing', maxSeconds);
  }

  /** Run through the intermission and champion screens until the next match is playable. */
  skipToNextMatch(): void {
    this.runUntil(() => this.state.phase === 'playing', 60);
  }

  /** Skip what is left of the intermission (the kill chain replay) and start the next match. */
  skipIntermission(): void {
    if (this.state.phase !== 'intermission') return;
    this.runUntil(() => this.state.phase !== 'intermission', this.cfg.intermissionSeconds + 1);
  }

  /** Skip what is left of the season champion screen. */
  skipChampion(): void {
    if (this.state.phase !== 'champion') return;
    this.runUntil(() => this.state.phase !== 'champion', this.cfg.championSeconds + 1);
  }

  /** The viewer picks the match winner (only during the first seconds of a match). */
  predict(nation: NationId): boolean {
    return setPrediction(this.ctx, nation);
  }

  get phase(): Phase {
    return this.state.phase;
  }

  /** The whole game as JSON text (state only; listeners are not saved). */
  serialize(): string {
    this.state.rngState = this.rng.state;
    return JSON.stringify(this.state);
  }

  /** Restore a game saved with serialize(). */
  static fromJSON(json: string, config: Config = CONFIG, agents?: AgentSetup): Engine {
    return new Engine({ state: JSON.parse(json) as GameState, config, agents });
  }
}
