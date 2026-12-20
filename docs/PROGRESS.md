# Progress log

## Phases

- [x] Phase 0: Project setup
- [x] Phase 1: Simulation core (awaiting approval)
- [ ] Phase 2: Balance and determinism
- [ ] Phase 3: Renderer
- [ ] Phase 4: UI panels
- [ ] Phase 5: Broadcast polish
- [ ] Phase 6: Phone and accessibility
- [ ] Phase 7: Reports, learning, stats, settings
- [ ] Phase 8: Veteran agents
- [ ] Phase 9: Ollama (stretch)
- [ ] Phase 10: Launch

## Decisions

- 2026-12-19: Same toolchain as bug-hunt (Vite, TypeScript, ESLint flat config, Prettier, Vitest). LICENSE name: Gerson Barrientos.
- Fonts are self-hosted via @fontsource (the prototype used Google Fonts).
- Vite `base` is `/cyber-war-arena/` for builds only; dev stays at `/`.

## Phase 1 notes
- Sim is in `src/sim/` (no DOM). State is plain JSON; RNG state is one number (mulberry32). Engine API: `new Engine({seed})`, `begin()`, `step()`, `runMatch()`, `skipToNextMatch()`, `predict()`, `serialize()` / `Engine.fromJSON()`.
- Nation "thoughts" are emitted as structured events (`thought`, `doctrineChosen`); the text is built by `src/narration/templates.ts` (B5.2 rule 5). Rex / Dr. Lin commentary comes in Phase 5.
- Slow motion, camera, particles, rings, banners and the timeline are renderer concerns (Phase 3). The sim holds the 6.5 s post-win "intermission" as a fixed sim-time period.
- Sample log: `docs/media/sample-match-seed6.txt` (`npm run selfplay -- 6`).
- Measured on 100 seeds, first match only (Phase 2 will do the real balance run): median 37.7 s, mean 47.2 s, p90 101 s, 2 of 100 matches > 300 s; wins split 32/33/33; exfil 94, ransomware only 4.

## Spec differences to resolve (prototype vs BUILD_PROMPT)
- Betrayal bonus: prototype decremented `focusN` before setting the bonus flag, so only 3 of the 4 focused attacks got +0.12. B6.10 says 4 attacks with the bonus. Implemented per spec (all 4).
- Hunt doubling: prototype doubled hunt weight for any doctrine with a hunt bonus (Fortress AND Hunter). B6.9 says Hunter. Implemented per spec (`config.defender.huntDoublers = ['hunter']`). This changes Fortress balance vs the prototype; Phase 2 will show the effect.
- Zero-day defense is never raised (the prototype could add +0.1 when a zero-day was the first step of a losing path).
- Season tie rule: random among tied leaders using the seeded RNG (prototype used a random sort).
- Betrayal focus is not cleared between matches (same as prototype).

- Speed options: prototype 0.6/1/2/4, spec 0.5/1/2/4/8. Following the spec.
- Season tie rule: prototype breaks ties randomly; will use the seeded RNG.
- Alliance dissolves between matches when the leader is gone or is an ally (prototype `nextMatch`); not in B6.10. Keeping it.

## Open questions

- Lighthouse (Phase 6) needs a dev dependency: ask before adding.

## Known bugs

- None yet.
