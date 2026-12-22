# Architecture

Cyber War Arena is a static site: no server, no database, no runtime calls to outside services (the optional local Ollama narrator is the one exception, and it is off by default and only offered on `localhost`).

The most important design decision is a hard wall between **the simulation** and **everything you can see or hear**. The simulation knows nothing about the screen. It only produces numbers and a stream of events. Everything else listens to that stream.

```mermaid
flowchart LR
  subgraph SIM["src/sim: pure TypeScript, no DOM"]
    RNG["Seeded RNG<br/>(mulberry32)"]
    ENGINE["Engine<br/>fixed 1/60 s step"]
    RULES["planner, defender,<br/>resolve, diplomacy, match"]
    STATE[("Game state<br/>plain JSON")]
    BUS{{"Event bus<br/>typed events"}}
    RNG --> ENGINE
    ENGINE --> RULES
    RULES <--> STATE
    RULES --> BUS
  end

  BUS --> RENDER["src/render<br/>canvas stage, effects,<br/>camera, kill chain replay"]
  BUS --> UI["src/ui<br/>scoreboard, panels, reports,<br/>stats, settings"]
  BUS --> NARR["src/narration<br/>commentary templates<br/>(+ optional Ollama text)"]
  BUS --> AUDIO["src/audio<br/>WebAudio tones"]
  BUS --> STORE["src/storage<br/>save, stats, model loader"]

  STATE -. read only .-> RENDER
  STATE -. read only .-> UI
  STORE -->|"load / save<br/>localStorage"| ENGINE
  MAIN["src/main.ts<br/>creates everything,<br/>runs the frame loop"] --> ENGINE
  MAIN --> RENDER
  MAIN --> UI

  TRAIN["training/<br/>headless self-play,<br/>balance report"] --> ENGINE
  TRAIN -->|"writes"| MODEL[("public/models/<br/>veteran-agents.json")]
  MODEL -->|"fetched only in<br/>Veteran mode"| STORE
```

## The parts

### `src/sim/`: the simulation (pure, deterministic)

- **`rng.ts`**: a small seeded random number generator (mulberry32). The same seed always gives the same sequence. Nothing in `src/sim` is allowed to call `Math.random()`.
- **`engine.ts`**: owns the game state and advances it in **fixed steps of 1/60 s**. Speed buttons and slow motion only change how many steps run per screen frame, never the size of a step. That is what makes a replay identical at 0.5× and 8×.
- **`planner.ts`**: the attacker's brain. Lists every possible move, scores it from the nation's _beliefs_, then mostly picks the best and sometimes explores.
- **`defender.ts`**: the defender's brain. Watches how far each rival has got, and switches between calm upkeep (patch, honeypot) and emergency responses (rotate credentials, segment, back up, hunt).
- **`resolve.ts`**: the rules for one attack: success chance, detection, what each side learns.
- **`diplomacy.ts`**: alliances against the leader, and betrayals.
- **`match.ts`**: match and season flow: doctrine choice, win checks, the end-of-match learning, the season champion.
- **`agents.ts`**: the tunable settings of a nation (what a "Rookie" or a trained "Veteran" is) and how they merge into the base config. Rules and success chances are never tunable.
- **`events.ts`**: the typed event bus. Every interesting thing (`attackLaunched`, `breach`, `allianceFormed`, `matchWon`, ...) is one event with a typed payload.
- **`config.ts`, `data/`**: every number and all content (12 techniques, 6 defenses, 4 doctrines, the network layout) in one place, so rules are changed in data and never hard-coded.
- **State is plain JSON.** That makes saving, loading and testing trivial: `Engine.fromJSON(save)` continues exactly where a game left off.

### `src/render/`: the canvas stage

Draws the three territories, machines, packets, rings, shields, particles, the camera (zoom, shake, slow motion) and the kill chain replay. It subscribes to bus events to _start_ effects and reads game state to _draw_. It never changes state. Spotlight mode (`spotlight.ts`) is pure helpers that decide which events involve the followed nation and where the camera should look. Layout is pure geometry, unit-tested for desktop and phone.

### `src/ui/`: the DOM panels

Scoreboard, predictions, command channel, war rooms, highlights, Hall of champions, legend, controls, the intro, the champion screen, after-action reports with Markdown export, the Learn page, the Stats page and the Settings dialog. Plain DOM and CSS, no framework. Pages are `#learn` and `#stats` views of the same HTML file.

### `src/narration/`: words

Commentary (Rex and Dr. Lin), captions and the AI nations' "thoughts" are **template functions of events**. They have their own random generator, so choosing a phrasing can never change the war. `ollama.ts` can optionally add LLM-written doctrine speeches and match recaps; it only returns text, times out after 4 s and falls back to the templates.

### `src/audio/`: sound

WebAudio tones driven by bus events, rate-limited so 8× speed is not noise. Off by default; starts on the first click (browsers require a user gesture).

### `src/storage/`: memory

`save.ts` (the current season and preferences in `localStorage`, validated on load so a corrupted save cannot crash the game), `stats.ts` (lifetime statistics under their own key), `model.ts` (fetches the trained Veteran model, only when Veteran mode is on).

### `training/`: headless tools

Run with `tsx`, no browser. `train.ts` evolves the Veteran agents by self-play (see [TRAINING.md](TRAINING.md)), `evaluate.ts` tests them on held-out seeds, `balance-report.ts` plays 43 seasons and checks the balance rules, `record-gif.ts` records the README GIF. They work because the simulation has no idea a screen exists: one match takes about 1 ms.

### `src/main.ts`

The only place where everything meets: builds the engine, stage and panels, runs the `requestAnimationFrame` loop, wires Settings and persistence.

## Why this shape

| Decision                              | What it buys                                                                                              |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Sim has no DOM and no `Math.random`   | Deterministic; testable in milliseconds; trainable headless                                               |
| Fixed time step                       | Same war at any speed; speed controls are just "how many steps this frame"                                |
| Event bus                             | Renderer, sound, commentary, stats and reports are independent listeners; adding one touches nothing else |
| Plain-JSON state                      | Save/load and replays for free; easy snapshots in tests                                                   |
| Narration separate from rules         | Phrasing variety and an optional LLM can never change who wins                                            |
| All numbers in `config.ts`            | Balance changes are one-line diffs, and training can tune them safely                                     |
| No framework, no runtime dependencies | About 40 KB of JavaScript gzipped; fast load; nothing to maintain                                         |

## How it is tested

- **Unit tests (Vitest):** rules, determinism (same seed gives identical event logs; save/load continues identically), balance (43 seasons must stay inside the published targets), narration, layout geometry, accessibility text, the Ollama client.
- **End-to-end (Playwright, on the production build):** play a full season at 8×, reload and continue, share links, Settings, Learn and Stats, axe accessibility scans on desktop and phone, the optional narrator with a fake Ollama server.
- **CI:** every push runs lint, typecheck, unit tests, build and the browser tests.
