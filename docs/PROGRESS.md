# Progress log

## Phases

- [x] Phase 0: Project setup
- [ ] Phase 1: Simulation core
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

## Spec differences to resolve (prototype vs BUILD_PROMPT)

- Speed options: prototype 0.6/1/2/4, spec 0.5/1/2/4/8. Following the spec.
- Season tie rule: prototype breaks ties randomly; will use the seeded RNG.
- Alliance dissolves between matches when the leader is gone or is an ally (prototype `nextMatch`); not in B6.10. Keeping it.

## Open questions

- Lighthouse (Phase 6) needs a dev dependency: ask before adding.

## Known bugs

- None yet.
