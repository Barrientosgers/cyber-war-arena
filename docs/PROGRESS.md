# Progress log

## Phases

- [x] Phase 0: Project setup
- [x] Phase 1: Simulation core (awaiting approval)
- [x] Phase 2: Balance and determinism (option B approved and applied; awaiting phase approval)
- [x] Phase 3: Renderer (awaiting approval)
- [x] Phase 4: UI panels
- [x] Phase 5: Broadcast polish
- [x] Phase 6: Phone and accessibility
- [x] Phase 7: Reports, learning, stats, settings
- [x] Phase 8: Veteran agents
- [x] Phase 9: Ollama (stretch)
- [x] Phase 10: Launch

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

## Phase 3 notes

- `src/render/`: `layout.ts` (pure geometry, unit tested), `background.ts` (offscreen hex grid), `camera.ts` (zoom, shake, slow motion), `effects.ts` (particles capped at 400, rings, banners, glitch), `nations.ts` (hulls, links, traffic, machines, letter badges), `timeline.ts`, `replay.ts` (basic kill chain overlay; Skip button comes in Phase 5), `stage.ts` (listens to the event bus and draws everything).
- The main loop (`main.ts`) gives the sim a whole number of fixed 1/60 s steps per frame: `budget += realDt * speed * camera.slow`. Slow motion and speed change how many steps run, never the step size.
- Evasion events now carry the `target` node (renderer needs it to place the BLINDED ring). Zero-day visuals come from the `breach` event (tech = zeroday).
- Temporary header controls (Pause/Play and Speed) so the stage can be driven; Phase 4 replaces them. `?seed=` and `?speed=` URL params work already (used by the screenshots and the smoke test).
- Reduced effects flag exists (`stage.setReduced`) and follows `prefers-reduced-motion`; the full accessibility pass is Phase 6.
- Bug found by the new E2E smoke test: `vite preview` ignored the `/cyber-war-arena/` base, so the built site 404'd its assets. Fixed in `vite.config.ts` (`isPreview`). Port 4173 on this Mac is used by an unrelated server, so Playwright's preview uses port 4399 and never reuses a running server.
- Screenshots: `docs/media/phase3-compare-1280.png` and `phase3-compare-390.png` (prototype left, new build right; not the same random war, so states differ), plus full-page shots.
- Known differences from the prototype: lower-third caption bar, intro overlay and all panels are Phase 4; letter badges (A/E/N) on machines and name tags are new.

## Phase 2: balance findings (2026-12-19)

`npm run balance` = 43 seasons / ~290-300 matches, Rookie agents, base seed 1000. Current numbers: **4/6 checks pass**.

| Check                          | Rule    | Result                                                 |
| ------------------------------ | ------- | ------------------------------------------------------ |
| Average match length           | 30-50 s | FAIL: 122 s (median 65 s, p90 282 s)                   |
| No match over 180 s            | 0       | FAIL: 56 matches; 3 never finished (aborted at 1000 s) |
| No nation wins > 45%           |         | pass: 35.1%                                            |
| Every doctrine >= 12%          |         | pass: Blitz 21.4% lowest                               |
| Both win types                 |         | pass: 269 exfil / 22 ransomware                        |
| Alliances in >= 20% of seasons |         | pass: 97.7%                                            |

**Fidelity check:** I ran the prototype's own simulation code headless (patched copy in the scratchpad, original untouched, same seeding). It gives mean 130 s, median 66 s, p90 286 s, 49 matches over 180 s, 7 stuck, ransomware 15/281. So the port is faithful; the spec's "35-45 s" pace does not hold for the prototype once learning carries over between matches (mean by match number: 69, 98, 77, 137, 121, 122, 148).

**Why:** defenses accumulate (catches +0.08, patching +0.035, decay only x0.993) faster than attackers can break in, so later matches stall.

**Single-lever sweep** (mean length / matches over 180 s): defenseDecay .98 -> 92 s / 28; caughtDefenseGain .04 -> 100 / 43; patch gains halved -> 98 / 42; hunt base .15 -> 76 / 19; faster attacks -> 57 / 14; **defender cooldownBase 3 -> 46 s / 4; 4 -> 36 s / 0**.

**Candidates tested over 4 base seeds (1000, 5000, 9000, 20000), 43 seasons each:**

- A: defender.cooldownBase 1.5 -> 4 (one number): 6/6, 5/6, 6/6, 5/6 (max matches over 180 s: 4).
- **B: defender.cooldownBase 1.5 -> 3.5 and resolve.defenseDecay 0.993 -> 0.985: 6/6 on all four seeds** (mean 34-36 s, p90 ~60 s, no match over 180 s).
- C: cooldownBase 3 + decay .98: 6/6, 5/6, 5/6, 6/6.

**Decision (2026-12-19): option B approved and applied.** `defender.cooldownBase` 1.5 -> 3.5 and `resolve.defenseDecay` 0.993 -> 0.985 (both commented in `config.ts`).

**Result after the change** (base seed 1000, 301 matches): 6/6 checks pass. Mean 35.1 s, median 31.3 s, p90 58.7 s, longest 132 s, none over 180 s. Wins 33.6 / 33.6 / 32.9%. Doctrines: Blitz 32.0%, Stealth 28.5%, Fortress 22.5%, Hunter 33.7%. Exfil 275 / ransomware 26. Alliances in 43/43 seasons. Seeds 5000, 9000, 20000 also pass 6/6 (longest match 174 s, 130 s, 175 s). The balance test now runs the full 43-season check inside `npm run check`.

## Spec differences to resolve (prototype vs BUILD_PROMPT)

- Betrayal bonus: prototype decremented `focusN` before setting the bonus flag, so only 3 of the 4 focused attacks got +0.12. B6.10 says 4 attacks with the bonus. Implemented per spec (all 4).
- Hunt doubling: prototype doubled hunt weight for any doctrine with a hunt bonus (Fortress AND Hunter). B6.9 says Hunter. Implemented per spec (`config.defender.huntDoublers = ['hunter']`). This changes Fortress balance vs the prototype; Phase 2 will show the effect.
- Zero-day defense is never raised (the prototype could add +0.1 when a zero-day was the first step of a losing path).
- Season tie rule: random among tied leaders using the seeded RNG (prototype used a random sort).
- Betrayal focus is not cleared between matches (same as prototype).

- Speed options: prototype 0.6/1/2/4, spec 0.5/1/2/4/8. Following the spec.
- Alliance dissolves between matches when the leader is gone or is an ally (prototype `nextMatch`); not in B6.10. Keeping it.

## Open questions

- Lighthouse (Phase 6) needs a dev dependency: ask before adding.

## Known bugs

- None yet.

## Phase 4 notes: UI panels

- Built: intro overlay, scoreboard (momentum and under-attack bars, status chips, prediction buttons), caption bar, commentary (Rex and Dr. Lin), command channel, war rooms, season highlights, Hall of champions, legend, footer. Controls: Play/Pause, speed (0.5x to 8x), Sound toggle (state only), New season. Keys: Space, +/-, M, S.
- The war starts only when the user clicks "Start the war".
- Added `src/ui/dom.ts` (small shared DOM helpers); it is not in the B5.3 folder list.
- Added `Engine.reset(seed)` for "New season".
- Pulled forward from Phase 5: prediction picks and the S key (step to next notable event).
- Commentary has one phrasing per event for now. Phase 5 adds at least 3 each.
- Sound is a toggle only; the audio engine is Phase 5. Settings and Learn are Phase 7.
- Momentum = decaying score: breaches up, evictions down, relaxes toward 0.5.
- Tests: 94 unit, 5 e2e (full season at 8x watched to the champion crowning).
- Screenshots: `docs/media/phase4-*.png`.

## Phase 5 notes: broadcast polish

- **Narration:** common events now have 3 phrasings each (picked with the narration's own dice, never the sim's). Wrong predictions get a Rex reaction too.
- **Sound** (`src/audio/sound.ts`): the prototype's tones, driven by bus events. `notesFor(event)` is a pure function (tested). Off by default; created on the first click (browsers require that). Rate-limited so 8x speed is not noise. Master volume exists in code; the slider is Phase 7 (Settings).
- **Kill chain Skip:** a real button over the replay (`Engine.skipIntermission()`), plus `Engine.skipChampion()` for the champion screen.
- **Champion screen:** shown over the stage during the champion phase, with a Continue button.
- **Save/load** (`src/storage/save.ts`): localStorage key `cyber-war-arena:save` holds the full game state and preferences (speed, sound, volume). Saved at every match start, every 10 s while running, and when the tab is hidden or closed. Loading validates the shape and ignores anything unexpected. A reload shows "Welcome back" with a Continue button.
- **Decision:** a link with `?seed=` is a fixed, repeatable run: it neither loads nor overwrites the viewer's saved season. "New season" replaces the save.
- **Decision:** the save is written only at consistent points (not inside the `seasonWon` event, which fires halfway through the season rollover).
- Highlights, commentary and the command channel are not saved; they refill as the war continues.
- Tests: 106 unit, 11 e2e. Screenshots: `docs/media/phase5-*.png`.

## Phase 6 notes: phone and accessibility

- **Lighthouse (mobile, production build, run with a one-off `npx lighthouse`, nothing added to package.json):** Performance 100, Accessibility 100, Best Practices 100, SEO 100. FCP 0.9 s, LCP 0.9 s, TBT 0 ms, CLS 0.002. This measures the intro screen (what a visitor loads).
- **First run was Performance 77**, found and fixed: (1) stage drawn at full rate behind the intro (TBT 1,040 ms) -> now about 8 fps until the war starts; (2) hexagon grid stroked per hexagon -> one path, one stroke; (3) missing favicon (404 console error) -> `public/favicon.svg`; (4) layout shift 0.42 from the canvas and scoreboard being sized by script -> their heights are reserved in CSS.
- **Frame rate while a war runs** (headless Chromium on this Mac, 1x speed, 4 s sample): 60 fps at 360, 390, 768, 1280 and 1920 px, worst frame 17 ms, no console errors. This is a desktop-class machine; real mid-range phones are not measured.
- **Dependency added (approved):** `@axe-core/playwright` (dev only). Tests scan the intro and a running war on desktop and phone and fail on serious or critical violations: none found.
- **Accessibility:** the canvas is `role="img"` with a live text description (who holds which machines, alliances, winner), rebuilt only when it changes (`src/ui/stageDescription.ts`). Reduced motion now follows live changes to the system setting. Verified: keyboard focus outlines, 44 px tap targets at 360/390/768/1280/1920, no sideways scrolling.
- **Layout fixes:** banner text shrinks to fit narrow stages (was clipped at 360 px); the scoreboard is always one row of three nations from 641 px up (it wrapped 2+1 at 768 px).
- **Not done yet:** the "Reduced effects" toggle in Settings (Phase 7) will use the same switch as the system setting.
- Tests: 109 unit, 21 e2e. Screenshots: `docs/media/phase6-{360,390,768,1280,1920}.png`.

## Phase 7 notes: reports, learning, stats, settings

- **After-action report** (`src/ui/report.ts`): `MatchRecorder` listens to the event bus and builds one report per finished match (winner, how, duration, doctrines, kill chain with MITRE IDs and the plain-English `how`, a table of every technique used, the losing nation's key defensive moves and whether each worked, and 1 to 3 lessons built from the techniques' `det` text). Opens from a "Match report" button during the replay or from a "Report" button in the highlights list. Opening pauses the war and closing resumes it. "Export report" downloads Markdown. The last 40 reports are kept in memory (they are not saved).
- **Stats page** (`src/storage/stats.ts`, `src/ui/stats.ts`): win rate by doctrine, attacker x technique heatmap, average match length, alliances, betrayals, seasons, theft vs ransom wins. Stored under its own key (`cyber-war-arena:stats`), so "New season" keeps the history. Doctrines are counted once per finished match so a reload mid-match cannot double count.
- **Learn page** (`src/ui/learn.ts`): 12 technique cards (MITRE link, plain-English text, how defenders stop it), 6 defenses, 4 doctrines, and a "How the AI thinks" explainer with a loop diagram. Numbers in the text (start belief, exploration rate, temperature) are read from the config.
- **Pages without a router library:** Learn and Stats are `#learn` and `#stats` views inside the same HTML file (`src/ui/views.ts`), so no multi-page build or folder change. The browser Back button works; the war pauses while a page is open.
- **Settings dialog** (`src/ui/settings.ts`, native `<dialog>`): seed (shown and editable; applying starts a new season with it), speed, sound volume, reduced effects, show/hide MITRE IDs, "Copy link to this season", "Reset everything" (two clicks). Preferences are saved with the game.
- **Share links:** `?seed=1234&speed=2`. Same seed, same war (tested: two separate browsers show the same first winner).
- **Step button** added next to the `S` key.
- **Not in this phase:** the Rookie/Veteran agent mode (needs the Veteran model from Phase 8; `agents=veteran` will be added to the link then). The stretch "spotlight / follow mode" (B9.8) is not started; the spec says to ask first.
- **Accessibility fixes found by axe while building:** the scrollable report body now takes keyboard focus; the heatmap uses a dark green with white text (a brighter green made neither white nor black text reach 4.5:1 in the middle of the range, caught by a unit test).
- **Bug found by tests:** `display:flex` on the header controls overrode `hidden`, so the controls stayed on the Learn page. Fixed with a global `[hidden]` rule.
- Lighthouse (mobile) after this phase: 100 / 100 / 100 / 100. JavaScript 37.8 KB gzipped.
- Tests: 126 unit, 29 e2e. Screenshots: `docs/media/phase7-*.png`.

## Phase 8 notes: Veteran agents

- **Method and numbers are in `docs/TRAINING.md`.** Evolution strategy with self-play; 64 genes; final model `public/models/veteran-agents.json` (run 3, 748 s of training, limit 30 min).
- **Results:** held-out 300 matches 52.3% (+/-5.7), fresh 900 matches 56.8% (+/-3.2), Rookie control 28.7%, luck 33%.
- **Decision (you chose):** the spec's 60% was not reachable (curve plateau about 55%), so the automated gate is **50%**, with the real numbers documented.
- **Decision (you chose):** the Veteran also gets starting experience (`startDef`, `startBel`: 22 extra genes, about +4 points). No rules change.
- **Decision (you chose):** all-Veteran matches average about 29 s (target 30-50 s) and one 191 s match appeared on one seed. Accepted and documented. Rookie mode unchanged (mean 35.1 s, all six checks pass).
- **Code:** `src/sim/agents.ts` (parameters, bounds, `cfgFor`), per-nation config in `SimContext.agentCfg`, planner/defender read it, `Engine.setAgents` (applies at next season start), `src/storage/model.ts` (fetches the model only in Veteran mode), Settings "Agents" select, `?agents=veteran` in share links, a small tag in the header. Rookie behaviour is byte-identical (all earlier determinism tests unchanged).
- **Failure mode:** if the model file cannot be loaded, the game falls back to Rookies and says so.
- **Stats** mix Rookie and Veteran seasons (not separated).
- **Not done:** spotlight / follow mode (stretch, ask first).
- Tests: 143 unit, 33 e2e. `npm run check` passes. JavaScript 39.4 KB gzipped.

## Phase 9 notes: optional local AI narrator (Ollama)

- **What it does** (`src/narration/ollama.ts`): when switched on, `llama3.2:3b` writes each nation's one-sentence doctrine speech at match start (added to the command channel) and a two-sentence recap after a match (shown by Rex). Everything else stays template-based. It only receives events and returns text, so it cannot affect the simulation (tested: same seed, same winner with it on or off).
- **Local only, off by default:** the Settings switch is hidden unless the page is served from `localhost` / `127.0.0.1`, so it never runs on GitHub Pages. The choice is saved with the other preferences.
- **Safety and speed:** 4 s timeout per request; any failure keeps the template text; text arriving after the next match started is dropped; one request at a time; output is stripped of tags, markdown and control characters, capped (speech 200 chars, recap 320), and shown as plain escaped text.
- **Found while testing for real:** on a cold model the first requests timed out at 4 s (loading takes about 4 s). Fixed with a quiet warm-up request when the narrator is switched on (the only request allowed to take longer, 40 s). After that each text takes about 1 s on this Mac.
- **Found by a unit test:** a quote in the middle of model output confused the sentence splitter. Double quotes are now removed everywhere.
- **Checkbox checks Ollama first:** it tells you if Ollama cannot be reached (and mentions `OLLAMA_ORIGINS`) or if the model is missing (`ollama pull llama3.2:3b`).
- **`OLLAMA_ORIGINS`:** I checked the real Ollama here: it allows `localhost` and `127.0.0.1` origins by default and refuses others (403), so it is only needed for other addresses. Documented in the README.
- **Not changed:** no new dependencies. Model name is a constant (`OLLAMA_MODEL`); no model picker.
- Tests: 16 new unit tests (sanitizer, prompts, timeout, narrator behaviour) and 6 new e2e tests with a fake Ollama server; see the totals in the commit message.

## Phase 10 notes: launch

- **Deploy:** `.github/workflows/deploy.yml` builds (`npm run check` first) and publishes `dist/` to GitHub Pages. It runs on every push to `main`, or by hand (Actions, "Deploy to GitHub Pages", Run workflow). It first ran on the `v1.0.0` tag and GitHub refused: the `github-pages` environment only allows the `main` branch to deploy, so the trigger was changed to `main`. Pages was switched to "GitHub Actions" mode with `gh api` (repo setting on your public repo). Live at https://barrientosgers.github.io/cyber-war-arena/ .
- **Docs:** `README.md` (recruiter skim plus engineer read, per B13), `docs/ARCHITECTURE.md` (Mermaid diagram and a tour of each part), `docs/TRAINING.md`, `docs/PORTFOLIO.md` (résumé bullet, site blurb, LinkedIn draft, 60-second explanation, 5 interview questions). The LinkedIn link in the README credits is a placeholder for you to fill.
- **GIF:** `docs/media/demo.gif` (640x320, about 3 MB, 16 s, about 10 fps), recorded by `training/record-gif.ts`. It copies the stage canvas each frame and writes the GIF with a small encoder in that file (median-cut palette, transparent deltas, LZW), so no dependency was added. First attempt used screenshots and got 2.2 fps; copying the canvas directly gave a smooth GIF.
- **Social preview:** `public/og-image.png` (1200x630) and Open Graph / Twitter tags in `index.html`.
- **Final checks (on this machine):** `npm run check` passes (159 unit tests); 39 browser tests pass; Lighthouse mobile 100 / 100 / 100 / 100 (FCP 0.9 s, LCP 0.9 s, TBT 10 ms, CLS 0); JavaScript 41.3 KB gzipped; Rookie balance: all six checks pass (mean 35.1 s, longest 132 s); Veteran evaluation 52.3% (gate 50%); all-Veteran balance: only the 30 s average fails (29.2 s), as accepted in Phase 8.
- **Live site verified (2026-12-21)** at https://barrientosgers.github.io/cyber-war-arena/ : desktop (1280 px) and phone (iPhone 13 profile) each play a full match with no console errors, no failed requests and no sideways scrolling; the Veteran model loads (`?agents=veteran`); the Ollama setting is hidden on github.io; `og-image.png`, favicon and model file all return 200. Lighthouse mobile on the live URL: 100 / 100 / 100 / 100. Screenshots: `docs/media/live-desktop.png`, `live-phone.png`.
- **Tag note:** `v1.0.0` points at the launch commit `f06acde`, whose deploy workflow was tag-triggered and got refused (see above). The fix is one commit later (`0cbe0fd`). Moving the tag would rewrite a published tag, so it is left for your decision.

## Post-launch: spotlight / follow mode (stretch B9.8)

- **What it does:** a _Follow_ button on each scoreboard card. While following a nation: the camera only zooms for events that involve it (other nations' big-event zooms are suppressed) and adds a gentle zoom (1.22) toward its own attacks, breaches and defenses; the nation's name tag on the map gets a pulsing "FOLLOWING" frame (words, not color alone); the command channel shows only its thoughts with a note, and keeps 60 lines so switching who you follow shows recent history. Click the button again to go back to the whole war.
- **Code:** `src/render/spotlight.ts` (pure: `involvesNation`, `focusSpot`), `Stage.spotlight`, `Scoreboard.setFollowing`, `CommandChannel.setFollowing` and `visibleLines`, wiring in `main.ts`.
- **Not saved:** following is a viewing choice, not a game setting, so it resets on reload. It never touches the simulation (tested: same seed, same winner with or without following).
- **Not added:** commentary is not filtered (the spec only asked for the camera and command channel); no keyboard shortcut or share-link parameter.
- Tests: 8 new unit tests (run on a real simulated match) and 2 new e2e tests. Totals: 167 unit, 41 e2e. JavaScript 42.2 KB gzipped. Screenshots: `docs/media/spotlight-desktop.png`, `spotlight-phone.png`.
