# Cyber War Arena: full build prompt for Claude Code (VS Code)

---

## Part A: How to start (for Gerson, not for Claude Code)

You already have VS Code, the Claude Code extension, Node.js and Git. Claude Code does all the setup itself: creating folders, copying files, installing packages and running git.

1. Both files are already in your Downloads folder:
   - `~/Downloads/BUILD_PROMPT.md` (this file)
   - `~/Downloads/cyber-war-prototype.html`
2. In VS Code: File → Open Folder → pick your home folder (`/Users/gersonbarrientos`, where `bug-hunt`, `isla-nube` and `phishcheck` live).
3. Open the Claude Code panel and paste this message:

   > Set up a new project for me. Create a folder called `cyber-war-arena` here, with `docs` and `prototype` folders inside it. Copy `~/Downloads/BUILD_PROMPT.md` into `cyber-war-arena/docs/`, and copy `~/Downloads/cyber-war-prototype.html` into `cyber-war-arena/prototype/`. Then read both files fully and summarize the plan in 10 bullet points. Don't write any code yet. After I approve, do Phase 0 inside `cyber-war-arena`, and handle all the setup yourself (git, installs, config), asking me before anything major as the prompt says.

4. If it asks permission to read Downloads or run commands, say yes.
5. After the summary, say **"approved, start Phase 0"**. After every phase it stops and waits for **"approved, next phase"** (or your changes).
6. After Phase 0, use File → Open Folder → `cyber-war-arena`, so new Claude Code chats start inside the project.
7. Starting a new chat later? Say: "Read `docs/BUILD_PROMPT.md` and `docs/PROGRESS.md`, then continue from where we left off."

---

## Part B: The prompt (everything below is for Claude Code)

### B1. Who you are and how we work

You are my senior engineer pair for **Cyber War Arena**, a portfolio project I will publish on my public GitHub and on GitHub Pages. I am Gerson, a software engineer. I want to understand every part of this code, because I will explain it in interviews.

**Working rules. Follow them in every phase:**

1. **Step by step.** Work on one phase at a time (see B12). Inside a phase, work in small steps and explain each step in 1–3 plain sentences before you do it.
2. **Ask before any major change.** A major change is any of these:
   - adding, removing or upgrading a dependency
   - changing the folder structure or renaming or deleting files
   - changing a simulation rule, formula or balance number from this spec
   - changing the visual design direction
   - any git action besides a normal local commit (push, force push, branch delete, rebase, history rewrite)
   - anything that would cost money, need an account, or need an API key
   When in doubt, ask. Give me 2–3 options with your recommendation first.
3. **Stop at every checkpoint.** At the end of every phase: run all checks (B10), show me a short summary (what you built, files changed, how to try it, test results), update `docs/PROGRESS.md`, make a commit, then **stop and wait** for "approved".
4. **Never break main.** `npm run check` (lint, type check, tests, build) must pass before every commit.
5. **Explain like a mentor.** When you introduce a pattern I may not know (seeded RNG, event bus, offscreen canvas, softmax, self-play), add a short comment in the code and one line in the phase summary.
6. **Keep a log.** Maintain `docs/PROGRESS.md` with: phases done, decisions made and why, open questions, known bugs.
7. **No guessing on spec gaps.** If this document does not cover something, ask me instead of inventing it. If the prototype and this document disagree, this document wins, but tell me about the difference.
8. **Be honest.** If a test fails, a number looks wrong, or something is harder than planned, say so right away.

### B2. What we are building

A live, animated website where **three AI nations (Aurora, Ember, Nyx) attack and defend each other's simulated computer networks.** They start knowing nothing and learn from every battle. They plan moves, guess their rivals' defenses, invent new attack versions, form alliances and betray each other. Viewers watch it like an **esports broadcast**: scoreboard, commentators, a command channel where the AIs explain their thinking, highlight banners, a kill chain replay when someone wins, 7-match seasons with a champion, and a "predict the winner" game.

It is also a **cybersecurity teaching tool**: every move is labeled with its real MITRE ATT&CK technique ID and explained in plain English.

**Elevator pitch for the README:** "Three AI nations wage a simulated cyber war in your browser. They learn, adapt, ally and betray, and every move teaches a real MITRE ATT&CK technique."

### B3. Hard constraints (never break these)

1. **100% free.** No paid services, no paid APIs, no API keys, no accounts beyond GitHub. Free and open-source libraries only (MIT, Apache-2.0, BSD or ISC licenses).
2. **Public on GitHub, hosted on GitHub Pages.** A static site with no backend server. Deployed by GitHub Actions.
3. **Simulation only. This is a safety rule.**
   - No real exploit code, payloads, malware, scanning, or network requests to any target. Techniques are abstract game moves with probabilities.
   - Plain-English descriptions explain *what* a technique is and *how defenders stop it*. They never give step-by-step instructions to do it for real.
   - The footer and README say clearly: "Everything is simulated. No real systems are attacked."
4. **Works offline once loaded.** No runtime calls to outside servers, except the optional local Ollama feature (Phase 9), which is off by default.
5. **Phone friendly.** It must look good and run smoothly from 360 px wide phones up to large desktops.
6. **Accessible.** It meets the checklist in B10.
7. **No tracking, analytics, or cookies.** Only localStorage, for the viewer's own saved season and settings.
8. **Readable code.** TypeScript with strict mode. Small, focused files. Clear names. No clever one-liners. The prototype is deliberately compressed and minified-looking; the real version must be clean.

### B4. The reference prototype

`prototype/cyber-war-prototype.html` is a working single-file version I built and tuned with Claude. It is the **source of truth for behavior, balance and look.** Port it carefully into a clean architecture. Do not reinvent it.

- Read the whole file before Phase 1.
- Before you port each feature, find it in the prototype and keep its numbers unless this document says otherwise.
- The prototype calls `window.claude?.hot`. That was only for its old hosting. Replace it with localStorage (B9.10).
- The prototype uses `Math.random()` everywhere. The real version uses a seeded RNG (B5.2).
- Keep `prototype/` in the repo, unchanged, as a reference. Mention it in the README ("v0 prototype").

### B5. Tech stack and architecture

#### B5.1 Stack (ask me before changing any of this)

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | Type safety; interview-friendly |
| Build/dev server | Vite | Fast, simple, builds a static site |
| Rendering | HTML5 Canvas 2D (no game engine) | Same as prototype, full control, light |
| UI panels | Plain TypeScript + DOM (no framework) | Small bundle; the UI is simple. If you think a framework is clearly better, ask first |
| Styling | Plain CSS with CSS variables (one file per area) | Matches the prototype's design tokens |
| Unit tests | Vitest | Fast, works with Vite |
| End-to-end tests | Playwright (Chromium is enough) | Desktop + phone smoke tests and screenshots |
| Lint/format | ESLint + Prettier | Clean, consistent code |
| Training scripts | TypeScript run with `tsx` on Node | Reuses the same simulation code headless |
| Deploy | GitHub Actions → GitHub Pages | Free hosting |
| Fonts | Chakra Petch (display) + Inter (body), **self-hosted** via `@fontsource` packages | Works offline; no Google Fonts call |

#### B5.2 Architecture rules

1. **The simulation is separate from the drawing.** `src/sim/` has zero DOM, canvas, audio or `window` code. It must run in Node for tests and training.
2. **Seeded RNG.** All randomness goes through one RNG object (use mulberry32 or a similar small seeded generator). The same seed plus the same settings gives the exact same match. This enables shareable replays (`?seed=…`), reliable tests, and training.
3. **Fixed time step.** The sim advances in fixed steps (for example 1/60 s of sim time). Speed controls change how many steps run per frame, not the step size. This keeps results identical at every speed.
4. **The event bus is how the sim talks to the view.** The sim emits typed events (`attackLaunched`, `attackResolved`, `breach`, `blocked`, `detected`, `evicted`, `honeypotTrap`, `ransomRestored`, `evasion`, `persistence`, `segmented`, `credentialsRotated`, `backupTaken`, `zeroDay`, `newVersion`, `allianceFormed`, `betrayal`, `intelShared`, `doctrineChosen`, `thought`, `matchWon`, `seasonWon`). The renderer, commentary, sound and reports subscribe. The sim never calls them directly.
5. **Commentary and AI "thoughts" are produced from events by template functions.** They are not hard-coded inside the rules. This lets Phase 9 swap in an LLM narrator.
6. **All tunable numbers live in one file**, `src/sim/config.ts`, with a comment on each one.
7. **The state can be serialized** to JSON, for save/load and debugging.

#### B5.3 Folder structure (propose changes before making them)

```
cyber-war-arena/
├─ prototype/cyber-war-prototype.html      # untouched reference
├─ docs/
│  ├─ BUILD_PROMPT.md                      # this file
│  ├─ PROGRESS.md                          # your running log
│  ├─ ARCHITECTURE.md                      # diagram + explanation (Phase 10)
│  └─ media/                               # screenshots, GIF for README
├─ public/
│  ├─ models/veteran-agents.json           # trained parameters (Phase 8)
│  └─ og-image.png                         # social preview image
├─ src/
│  ├─ main.ts                              # boots app, wires everything
│  ├─ sim/                                 # PURE simulation, no DOM
│  │  ├─ config.ts                         # every tunable number
│  │  ├─ rng.ts                            # seeded RNG + weighted pick + softmax
│  │  ├─ data/techniques.ts                # 12 techniques (B6.3)
│  │  ├─ data/defenses.ts                  # 6 defenses (B6.4)
│  │  ├─ data/doctrines.ts                 # 4 doctrines (B6.5)
│  │  ├─ data/network.ts                   # nodes, links, entry points (B6.2)
│  │  ├─ types.ts                          # Nation, Packet, MatchState, SimEvent…
│  │  ├─ nation.ts                         # create nation, learning updates
│  │  ├─ planner.ts                        # attacker decision-making (B6.7)
│  │  ├─ defender.ts                       # defender decision-making (B6.9)
│  │  ├─ resolve.ts                        # attack outcome rules (B6.6)
│  │  ├─ diplomacy.ts                      # alliances + betrayal (B6.10)
│  │  ├─ match.ts                          # match/season flow, win, predictions
│  │  ├─ events.ts                         # typed event bus
│  │  └─ engine.ts                         # fixed-step loop, public API
│  ├─ render/                              # canvas drawing only
│  │  ├─ layout.ts                         # 'tri' + 'rows' geometry (B8)
│  │  ├─ background.ts                     # hex grid, vignette (offscreen)
│  │  ├─ stage.ts                          # main draw orchestration
│  │  ├─ nations.ts                        # territory hulls, nodes, links
│  │  ├─ effects.ts                        # packets, particles, rings, banners
│  │  ├─ camera.ts                         # zoom, shake, slow motion
│  │  ├─ timeline.ts                       # match timeline strip
│  │  └─ replay.ts                         # kill chain replay
│  ├─ ui/                                  # DOM panels
│  │  ├─ scoreboard.ts  controls.ts  commentary.ts  commandChannel.ts
│  │  ├─ warRooms.ts  highlights.ts  champions.ts  legend.ts
│  │  ├─ intro.ts  prediction.ts  report.ts  learn.ts  stats.ts  settings.ts
│  ├─ narration/
│  │  ├─ templates.ts                      # Rex + Dr. Lin + nation thoughts
│  │  └─ ollama.ts                         # optional local LLM (Phase 9)
│  ├─ audio/sound.ts                       # WebAudio tones
│  ├─ storage/save.ts                      # localStorage
│  └─ styles/ tokens.css base.css layout.css panels.css phone.css
├─ training/
│  ├─ selfplay.ts                          # headless matches
│  ├─ train.ts                             # tune parameters (Phase 8)
│  └─ balance-report.ts                    # prints stats table
├─ tests/
│  ├─ unit/…                               # Vitest
│  └─ e2e/…                                # Playwright
├─ .github/workflows/ci.yml  deploy.yml
├─ index.html  package.json  tsconfig.json  vite.config.ts
├─ .eslintrc / eslint.config.js  .prettierrc  .gitignore
├─ LICENSE (MIT)  README.md
```

### B6. Simulation spec (port these rules exactly)

All numbers below come from the tuned prototype. Put each one in `config.ts`.

#### B6.1 Nations

Three nations, each with a name, a color and an angle (used by the desktop layout):

| Nation | Color | Angle |
|---|---|---|
| Aurora | `#22D3EE` (cyan) | −90° (top) |
| Ember | `#FB923C` (orange) | 25° (lower right) |
| Nyx | `#A78BFA` (purple) | 155° (lower left) |

Each nation stores:
- `w[tech]`: attack preference weights. Start at 1. Exceptions: Supply chain 0.5, Ransomware 0.8. Clamp to [0.05, 20] after every resolve.
- `def[tech]`: defense level per technique. Starts at 0.05. Zero-day defense is always 0.
- `ver[tech]`: technique version, starts at 1.
- `dw[defense]`: defense action weights, start at 1.
- `docW[doctrine]`: doctrine weights, start at 1.
- `doc`: the current doctrine.
- `wins`: wins this season.
- `held[enemy]`: set of the enemy's nodes this nation controls.
- `path[enemy]`: ordered list of `{node, tech}` steps, for the kill chain replay.
- `anch`: set of `"Enemy:node"` persistence anchors.
- `bel[enemy][tech]`: **beliefs**, this nation's estimate of each rival's defense per technique. Starts at 0.15.
- `obs[tech]`: how many times this nation has observed each technique used against it.
- `busy`: has a packet in flight. Attack cooldown `cd`, defense cooldown `dcd`.
- Temporary states: `honey` (honeypot seconds left), `seg` (segmentation seconds left), `backup` (bool), `zero` (zero-day used this match), `ally`, `focus` + `focusN` (betrayal target and attacks left), `fav` (current favorite technique, for "switching tactics" thoughts).

#### B6.2 The network (same for every nation)

Each node has a depth `d` (0 = edge, 1 = deepest), an offset `o` (sideways spread), a value `v`, and an icon.

| id | Name | d | o | value | entry point? | icon |
|---|---|---|---|---|---|---|
| mail | Mail | 0 | −1.8 | 1 | yes | mail |
| web | Web server | 0 | −0.6 | 1 | yes | server |
| lap1 | Laptop | 0 | 0.6 | 1 | yes | laptop |
| lap2 | Laptop | 0 | 1.8 | 1 | yes | laptop |
| file | File server | 0.42 | 0 | 2 | no | server |
| dc | Domain ctrl | 0.7 | −0.9 | 3 | no | key |
| db | Crown jewels | 0.95 | 0.8 | 4 | no | star |

Honeypot decoy position: desktop `{d: .24, o: 3}`, phone `{d: .25, o: −2.3}`.

**Links (one direction, attacker moves deeper):** mail→lap1, mail→lap2; web→file; lap1→file, lap1→dc; lap2→file; file→dc, file→db; dc→db.
While a nation is **segmented**, its file→db link is cut.

**Which entry techniques work on which entry node:**
- mail: Phishing, Password spraying, Supply chain
- web: Exploit public app, Password spraying, Supply chain
- lap1: Phishing, Password spraying, Supply chain
- lap2: Phishing, Password spraying

#### B6.3 Techniques (12)

| key | Name | MITRE | Stage | Base success |
|---|---|---|---|---|
| phish | Phishing | T1566 | entry | 0.45 |
| exploit | Exploit public app | T1190 | entry | 0.35 |
| spray | Password spraying | T1110 | entry | 0.30 |
| supply | Supply chain | T1195 | entry | 0.30 |
| creds | Credential dumping | T1003 | lateral | 0.45 |
| pth | Pass-the-hash | T1550 | lateral | 0.40 |
| privesc | Privilege escalation | T1068 | lateral | 0.35 |
| evade | Defense evasion | T1562 | utility | 0.40 |
| persist | Persistence | T1053 | utility | 0.50 |
| zeroday | Zero-day | T1203 | special | 0.90 |
| exfil | Exfiltration | T1041 | exfil | 0.50 |
| ransom | Ransomware | T1486 | exfil | 0.45 |

Copy each technique's plain-English `how` text ("a fake email tricks an employee…") and `det` text (how defenders catch it) **exactly** from the prototype's `TECH` object. Add one more field, `learn`: 2–3 sentences for the Learn page (B9.7), plus a link to the real MITRE page (`https://attack.mitre.org/techniques/T1566/`). Zero-day is not in the normal attack pool. It is used only by the planner rule in B6.7.

#### B6.4 Defenses (6)

Patch systems, Threat hunt, Deploy honeypot, Segment network, Rotate credentials, Make backups. Rules are in B6.9.

#### B6.5 Doctrines (4)

| key | Name | atk speed × | def speed × | stealth × (detection) | hunt bonus | Motto |
|---|---|---|---|---|---|---|
| blitz | Blitz | 1.45 | 0.7 | 1.0 | 0 | "Hit fast, hit everywhere. Speed beats defense." |
| stealth | Stealth | 0.85 | 1.0 | 0.55 | 0 | "Move quietly. If they never see us, they never stop us." |
| fortress | Fortress | 0.8 | 1.7 | 1.0 | 0.05 | "Defense first. Let them break themselves on our walls." |
| hunter | Hunter | 1.0 | 1.25 | 1.0 | 0.25 | "Assume they are already inside. Find them and throw them out." |

At the start of each match, every nation picks a doctrine by weighted random from `docW`, and posts a thought: "Doctrine for match N: X. <motto>".
After a match: winner `docW[doc] × 1.3` (max 6); the nation that lost `docW[doc] × 0.8` (min 0.3).

#### B6.6 Resolving an attack

When a packet arrives (`d` = defender's defense vs this technique; for zero-day, `d = 0`):

- **Success** if `rng < min(0.92, base × (1 − 0.7·d) + betrayalBonus)`. The betrayal bonus is 0.12 during a betrayal focus.
- **Caught** if `rng < (zero-day ? 0.10 : (0.08 + 0.45·d) × attackerDoctrine.stealth + defenderDoctrine.hunt × 0.2)`.
- Using a zero-day sets `zero = true` (once per match).
- **Belief updates** (not for zero-day): success → `bel × 0.75`; failure → `bel += (1 − bel) × 0.25`; caught → `bel = min(0.95, bel + 0.08)`. On failure or caught, the defender's `obs[tech]` += 1.
- **On success:** `w[tech] × 1.18`; the attacker's own `def[tech] += 0.02` (max 0.95) ("learning by doing").
  - exfil → **attacker wins the match** (B6.11).
  - ransom → if defender has backups: no win, `w.ransom × 0.6`, belief for ransom = 0.95, defender `dw.backup × 1.3` (max 8), "RESTORED" ring, highlight. Else **attacker wins** by ransomware.
  - evade → defender's strongest defense × 0.72 ("BLINDED").
  - persist → add anchor `"Enemy:node"` ("ANCHORED").
  - other → attacker now holds the node; push `{node, tech}` to path; node glitch effect; particles (44 if dc or zero-day, else 16); screen shake (9 if dc, else 3). Special banners: zero-day, domain controller breached, vault reached.
- **On failure:** `w[tech] × 0.92`, a shield ring at the target.
- **If caught:** defender `def[tech] += 0.08` (max 0.9); attacker `w[tech] × 0.86`; "DETECTED" ring. If the attack succeeded on a held node (not utility), **evict**: if an anchor exists for that node, remove the anchor instead (persistence saves them once). If the defender has an ally, the ally's `def[tech] += 0.06` ("INTEL SHARED").
- **Honeypot:** while the defender's honeypot is active, an **entry** attack has a 25% chance to hit the decoy instead. Then: `bel += (1−bel)×0.2`; defender `obs += 1`, `def += 0.1` (max 0.9); attacker `w × 0.85`, `cd += 1.2`; defender `dw.honeypot × 1.25` (max 8); "TRAPPED" ring.
- **New weapon version:** if the defender's `def[tech] > 0.7` (not zero-day), there is a 7% chance the attacker invents v+1: `ver += 1`, defender `def × 0.5`, belief × 0.5, `w = max(w, 1.6)`, banner "NEW WEAPON: <NAME> vN".
- **Every resolve:** clamp weights, and the defender's defenses decay `× 0.993` (min 0.02).
- **Attack cooldown** after resolve: `(0.4 + rng × 0.6) / doctrine.atk` seconds.
- Packet travel time: entry and zero-day 1.2 s, others 0.85 s.

#### B6.7 The attack planner (the "smart" attacker)

1. **Pick a target nation** (never your ally). During a betrayal focus, always attack the betrayed nation (counts down `focusN`). Otherwise weighted random, where weight = `0.4 + 2 × (nodes I hold in them) + 1.5 if they lead the season + 1.2 if they hold any of my nodes + 2 × softness`. Softness = the average of `(1 − belief)` over non-utility techniques.
2. **List candidate moves:**
   - If I hold their crown jewels: exfil (value 6) and ransom (value 6.4 × (1 − belief.ransom)).
   - Else: for each frontier node (a neighbor of a held node that I do not hold, respecting segmentation), creds / pth / privesc with value `nodeVal`.
   - If I hold fewer than 2 nodes, or 30% of the time: every entry technique on every un-held entry node, value 1.2.
   - If I hold anything: evade on a random held node (value `0.5 + 2 × avg belief`), and persist on each un-anchored held node (value `0.3 + 0.35 × node value`).
   - `nodeVal = value + 1.5 if it links to crown jewels + 1 if it is the domain controller`.
3. **Score each move:** `ps = base × (1 − 0.7 × belief)`, `pd = (0.08 + 0.45 × belief) × stealth`, `score = ps × value − 1.1 × pd + 0.12 × ln(w + 0.01)`.
4. **Choose:** 12% of the time pick uniformly at random (exploration). Otherwise softmax over scores with temperature 0.3.
5. **Zero-day rule:** if not used yet this match, the move is lateral, the target is dc or db, and `ps < 0.3`, then a 30% chance to swap in the zero-day, with the thought "X's <node> is too well defended (N% odds). Spending our zero-day."
6. 14% of the time post a planning thought: "Plan: <tech> on <enemy>'s <node>. We estimate N% success and M% risk of being seen."
7. Packets start from the internet hub (desktop) or the left bus (phone). Lateral moves and zero-days start from a held neighbor node if there is one.
8. After resolving, if the favorite technique changed, 80% chance of the thought "<old> keeps getting caught. Switching to <new>." The favorite uses non-utility techniques only.

#### B6.8 Match timing

The target pace is **about 35–45 seconds of sim time per match** at 1× speed. The balance test (B10.2) checks this.

#### B6.9 The defender

Defense cooldown: `(1.5 + rng) / doctrine.def` seconds. Options available:
- patch: always.
- hunt: if any enemy holds a node.
- honeypot: if not active.
- segment: if not active and an enemy holds my file server.
- rotate: if any enemy's path uses creds or pth.
- backup: if not taken and an enemy holds my dc or file server.

Weights start from `dw`. Hunter doctrine doubles hunt. **Threat** = the highest enemy progress (sum of node values held). If threat ≥ 5: rotate × 2.5, segment × 2, backup × 3, hunt × 1.5 (emergency mode). Else, if nobody is inside: patch × 1.6, honeypot × 1.3.

- **Patch:** the 2 techniques observed most often get `+0.035`. All 4 entry techniques get `+0.008` (max 0.9). `dw.patch × 0.98` (min 0.3). If the top one was observed more than twice, a 30% chance of the thought "We keep seeing X. Predicting more of it, so we are hardening there first."
- **Hunt:** pick a random intruder and one of their nodes. Success chance `0.3 + doctrine.hunt` → evict (or remove an anchor), `dw.hunt × 1.15` (max 8). On failure, `dw.hunt × 0.95` (min 0.3).
- **Honeypot:** active for 8 s.
- **Segment:** active for 9 s and cuts file→db.
- **Rotate:** evicts every foothold that was taken with creds or pth. The defender's own attack cooldown += 1 (it is disruptive). If anything was evicted: `dw.rotate × 1.2`.
- **Backup:** sets `backup = true` for the rest of the match.

#### B6.10 Alliances and betrayal (checked once per sim second)

- With no alliance active, a season leader exists, and match ≥ 2: a 5% chance that the other two nations ally against the leader. Show the banner "ALLIANCE FORMED" and the thoughts ("<Leader> is too strong alone…" / "Agreed. For now.").
- Allies do not attack each other, and they share threat intel (B6.6).
- With an alliance active: a 1.2% chance of **betrayal**. One ally breaks it, focuses the former ally for 4 attacks with the +0.12 success bonus, and shows the banner "BETRAYAL!".
- Copy the exact behavior and text from the prototype's `allianceTick`.

#### B6.11 Winning, seasons, and predictions

- **A match is won** by exfiltration or ransomware (without backups). Effects: a big particle burst (100), shake 14, slow motion 0.35, camera zoom on the vault, a winner banner ("CROWN JEWELS STOLEN" or "RANSOMWARE DEPLOYED", plus "<NAME> WINS MATCH N · DOCTRINE: X"), a highlight, then the **kill chain replay** (B7.7). The board then resets for the next match (holdings cleared, temporary defenses off). Learned weights, defenses and beliefs carry over.
- The loser's defense against the first technique in the winning path += 0.1 (it learned how it lost).
- **Season** = 7 matches. The nation with the most wins is champion (ties: copy the prototype's tie rule). Show a champion screen, add to the champions list, then a new season starts with wins reset. The agents keep their learning unless the viewer clicks "New season (reset AI)".
- **Prediction game:** for the first 12 seconds of each match the viewer can pick a winner. Track correct / total and the streak, and show them in the scoreboard. Rex reacts ("And you called it! Your prediction streak is N.").

### B7. Presentation spec (match the prototype's look, then improve it)

#### B7.1 Design tokens (`styles/tokens.css`)

Background `#070B10`, panel `#0F151C`, panel2 `#151D26`, line `#243040`, ink `#E8EDF2`, soft `#B8C3CE`, mute `#8A97A5`, red `#F87171`, nation colors as in B6.1, new-weapon purple `#C4B5FD`. Display font Chakra Petch 500/600/700; body font Inter 400/500/600. The title has a gradient across the three nation colors. Corner radius 14 px on cards. Dark theme only (`color-scheme: dark`).

#### B7.2 Page sections, top to bottom

1. **Header:** title "Cyber War Arena", subtitle, controls: Play/Pause, Speed (0.5×, 1×, 2×, 4×, 8×), Sound on/off (off by default), New season, Settings.
2. **Scoreboard:** esports style. For each nation: name, color, wins, current doctrine, momentum bar, "under attack" bar. Also season and match number, match clock, prediction record.
3. **Stage:** the main canvas, the timeline strip under it, a lower-third caption bar (tag + sentence describing the latest event), and the intro overlay with a "Start the war" button and the tip "Turn on sound and try 2× speed".
4. **Commentary** (Rex · play-by-play, avatar "RX"; Dr. Lin · security analyst, avatar "DL"; the last 3 lines) and the **Command channel** (the last 6 nation thoughts, colored by nation).
5. **War rooms:** one card per nation: doctrine, favorite attack, top defenses as bars, technique versions, "Intel: the weakest spot it has found in each rival" (from beliefs), ally status.
6. **Highlights** (the last 8, labeled "S<season> M<match> · …") and **Champions** (a list per season).
7. **Legend:** the node icons and what each ring label means (TRAPPED, DETECTED, BLINDED, ANCHORED, RESTORED, SEGMENTED, HUNTING, INTEL SHARED).
8. **Footer:** "Everything is simulated. No real systems are attacked." plus links to GitHub, the Learn page and MITRE ATT&CK.

#### B7.3 Stage visuals (port all of these from the prototype)

- Pre-rendered **hexagon grid** background (radius 16, stroke `#162333`) with a radial **vignette**, drawn once to an offscreen canvas on each resize.
- Desktop: a **radar sweep** rotating around the internet hub (0.7 rad/s, cyan gradient), **3 radar rings**, and a slow **scan line** moving down the stage.
- **Territory zones:** a convex hull around each nation's nodes, drawn solid on an offscreen layer canvas (a 46 px rounded stroke plus fill) and then composited at alpha 0.11. When under attack it pulses (`0.13 + 0.06 × sin(t×6)`) with a **red dashed outline**.
- **Links** between nodes, with **traffic dots** moving along them. Links the attacker controls stream bigger dots in the attacker's color.
- **Nodes** with icons and glow (shadowBlur). Brighter when captured; shows the captor's color.
- **Packets** fly along curved paths with trails in the attacker's color.
- **Rings** with labels (B7.2 #7), a **shield** effect on blocks, **particles** on breaches.
- **Corner brackets** (cyan `#4FD1E8`, width 2) framing the stage.
- **Banners** with a glitch effect (cyan and pink split for a moment) for big moments.
- **Camera:** zoom to the action on big events (1.35–1.45×), screen shake, slow motion on wins.
- **Glitch** effect on a node right after it is breached.
- Effects respect `prefers-reduced-motion` (B10.4).

#### B7.4 Timeline strip

A 34 px tall canvas under the stage showing this match's events as colored ticks over time. Big events are taller ticks.

#### B7.5 Commentary system

Port all Rex and Dr. Lin lines from the prototype into `narration/templates.ts` as functions of events. Keep the same chance rates. Dr. Lin teaches (she explains the technique or defense); Rex hypes. Add variety: at least 3 phrasings for the common events, so it does not feel repetitive.

#### B7.6 Sound

WebAudio tones only, no audio files. Copy the prototype's `tone()` sounds per event (banner chime, breach sawtooth, block blip, detection beeps, honeypot). Master volume in Settings. Sound is off until the viewer turns it on.

#### B7.7 Kill chain replay

After a win, replay the winner's path step by step on the stage. Highlight each node in order, label each step with the technique name and MITRE ID, and end at the crown jewels. Port it from the prototype's `reveal` logic. Add a "Skip" button.

### B8. Phone layout

- `MODE = 'rows'` when the stage is narrower than 640 px; otherwise `'tri'`.
- **Tri (desktop):** the three nations sit around a central internet hub at their angles. Copy the prototype's `geo()`: `R0 = min(W,H)×0.12`, `R1 = min(W×0.36, H×0.46)`, `cy = min(H×0.63, R0+R1+62)`, spacing `min(W,H)×0.05`. Canvas height `clamp(540, W×0.5, 640)`.
- **Rows (phone):** the nations are stacked as three rows, with an "internet bus" line on the left that packets come from. Copy `rg()`. Canvas height `clamp(540, W×1.55, 640)`.
- Node scale `S`: copy the prototype's formulas.
- On phones the scoreboard collapses to a compact 3-column version; the controls become a grid; panels stack in one column; all tap targets are at least 44 px.
- Test at 360, 390, 768, 1280 and 1920 px widths.
- Handle device pixel ratio for sharp drawing. Re-layout on resize using a ResizeObserver.

### B9. New features for the full version (beyond the prototype)

Build these in the phases listed in B12. Items marked *stretch* are optional; ask me before starting one.

1. **Settings panel:** seed (shown and editable), speed, sound volume, reduced effects toggle, agent mode (Rookie or Veteran, see 6), show/hide MITRE IDs.
2. **Shareable matches:** URL parameters `?seed=1234&speed=2&agents=veteran`, and a "Copy link to this season" button. The same seed replays the same war.
3. **Step controls:** pause, then step one event at a time (great for teaching).
4. **After-action report** for each match (opens after the replay, or from the highlights list):
   - winner, how they won, match duration, doctrines used
   - the kill chain as a numbered list with technique, MITRE ID, and plain-English `how`
   - a table of every technique used: attempts, successes, detections, success %
   - the defender's key moves and which ones worked
   - "Lessons for real defenders": 2–3 lines built from the `det` text of the techniques that mattered
   - an "Export report" button (downloads Markdown)
5. **Stats page:** win rate by doctrine, technique success heatmap (attacker × technique), average match length, alliance and betrayal counts. Use simple canvas or SVG charts with no chart library (ask me if you want one).
6. **Rookie vs Veteran agents:**
   - Rookie = the prototype behavior, starting from zero and learning live.
   - Veteran = loads `public/models/veteran-agents.json`, the starting weights, planner parameters and doctrine weights produced by self-play training (Phase 8). Veterans should beat Rookies in a fair test.
7. **Learn page:** a glossary card for each technique and defense (name, MITRE ID with a link, the plain-English `learn` text, how defenders stop it), plus a short "How the AI thinks" explainer (beliefs, planner scoring, exploration, doctrines) with a small diagram.
8. **Spotlight / follow mode** *(stretch)*: click a nation to follow it. The camera favors its actions, and the command channel shows only its thoughts.
9. **Ollama commanders** *(stretch, Phase 9)*: see B12 Phase 9.
10. **Save:** localStorage keeps season, match, wins, champions, prediction stats, settings and (optional) learned agent state. A "Reset everything" button in Settings.
11. **Social preview:** Open Graph tags and `public/og-image.png` (a 1200×630 screenshot of the stage mid-match), so the link looks good when shared on LinkedIn.

### B10. Quality bar

#### B10.1 Commands (in `package.json`)

`dev`, `build`, `preview`, `test` (Vitest), `test:e2e` (Playwright), `lint`, `format`, `typecheck`, `check` (lint + typecheck + test + build), `selfplay`, `balance`, `train`.

#### B10.2 Tests

**Unit tests (Vitest), at least:**
- RNG: the same seed gives the same sequence; weighted pick and softmax are correct.
- Resolve: each branch of B6.6 (success, failure, caught, eviction, anchor saves once, honeypot, backups beat ransomware, evasion, persistence, new version, intel sharing). Use a stubbed RNG to force outcomes.
- Planner: never targets an ally; respects segmentation; uses the zero-day only once per match and only under its rule; exfil and ransom are offered only when holding db.
- Defender: option availability rules; emergency weights at threat ≥ 5.
- Diplomacy: alliance only when a leader exists and match ≥ 2; betrayal sets focus 4 and the bonus.
- Match: win resets the board but keeps learning; season ends after 7; champion chosen.
- Determinism: two full headless matches with the same seed produce identical event logs.
- Serialization: save → load → continue gives the same result as continuing without saving.

**Balance test** (`npm run balance`, also a Vitest test with fewer matches):
- Run 300 headless matches (Rookie agents, random seeds).
- Average match length is between 30 and 50 sim seconds; no match exceeds 180 s (if one does, flag it).
- No nation wins more than 45% over the 300 (they are symmetric, so expect about 33%).
- Every doctrine wins at least 12% of the matches it is used in.
- Both win types happen (exfil and ransomware).
- Alliances form in at least 20% of seasons.
- Print a table. If any check fails, show me before you change any number.

**E2E (Playwright):**
- Desktop 1280×800 and phone 390×844: the page loads, there are no console errors, clicking "Start the war" runs a match, and a winner appears within 120 s at 8× speed.
- Save a screenshot of each to `docs/media/`.
- The URL seed reproduces the same first winner.

#### B10.3 Performance

- 60 fps on a desktop browser and smooth on a mid-range phone. Cap particles (for example 400) and rings.
- Pre-render static layers (background, hulls when nothing changes).
- Pause rendering when the tab is hidden.
- Bundle size: JavaScript under 150 KB gzipped (excluding fonts).
- Lighthouse score (mobile) ≥ 90 for Performance, Accessibility and Best Practices. Report the numbers.

#### B10.4 Accessibility checklist

- All controls are real `<button>`s with labels; keyboard: Space = play/pause, +/− = speed, M = sound, S = step.
- Visible focus outlines.
- Text contrast at least 4.5:1 on panels.
- Do not rely on color alone: nations also have a letter badge (A / E / N) on their nodes and in the panels.
- `prefers-reduced-motion`: no shake, no zoom, no glitch, a slower scan line, and fewer particles. The same applies with the "Reduced effects" setting.
- The lower-third caption is an `aria-live="polite"` region, throttled to at most one announcement every 3 seconds, so screen reader users can follow the war.
- The canvas has a text alternative describing the current state (who holds what).

### B11. Git and GitHub

- Initialize git in Phase 0 and create a **public** GitHub repo named `cyber-war-arena` (ask before running `gh repo create`).
- Commit after each step that passes `npm run check`, using clear messages (`feat(sim): port attack planner`, `test: add resolve branch tests`, `fix(render): hull alpha on phones`).
- Push only after I approve a phase.
- CI workflow: on every push and pull request, run `npm ci` and `npm run check`, plus the Playwright tests.
- Deploy workflow: on push to `main`, build and deploy to GitHub Pages. Set `base` in `vite.config.ts` to `/cyber-war-arena/`. Tell me which repo setting to change (Settings → Pages → Source: GitHub Actions).
- Tag `v1.0.0` at the end, with a GitHub Release that has notes and the GIF.

### B12. Phases (do them in order; stop at each checkpoint)

**Phase 0: Project setup**
- Scaffold Vite + TypeScript (vanilla template). Add ESLint, Prettier, Vitest, Playwright, tsx, @fontsource packages. Add the scripts from B10.1, `.gitignore`, MIT `LICENSE` (ask me for the exact name to put on it), a placeholder `README.md`, and `docs/PROGRESS.md`.
- Create the folder structure (B5.3) with empty, commented files.
- Set up git and the CI workflow (deploy comes in Phase 10).
- **Done when:** `npm run dev` shows a blank dark page with the title in the right fonts, and `npm run check` passes. **STOP.**

**Phase 1: Simulation core (no drawing)**
- Port the data (B6.2–B6.5), RNG, types, event bus, nation creation, resolve, planner, defender, diplomacy, match flow, engine. Add `config.ts` with every number.
- Unit tests from B10.2 (except E2E).
- A tiny `training/selfplay.ts` that runs one match and prints the event log as readable text.
- **Done when:** tests pass, and one headless match prints a sensible story ending in a win. **STOP.** Show me a sample log.

**Phase 2: Balance and determinism**
- Build `training/balance-report.ts` and the balance test. Run it and show me the table.
- If something fails, propose changes with reasons. Do not change numbers until I approve.
- **Done when:** all balance checks pass and two runs with the same seed match exactly. **STOP.**

**Phase 3: Renderer**
- Layout (tri + rows), background, nations (hulls, links, traffic dots, nodes, glow, letter badges), packets, particles, rings, shields, banners with glitch, camera (zoom, shake, slow motion), corner brackets, radar, scan line, timeline strip.
- Connect to the engine via events. Use a fixed-step loop with the speed control.
- **Done when:** the stage looks like the prototype or better at 1280 and 390 px. Save side-by-side screenshots (prototype vs new) to `docs/media/` and show me. **STOP.**

**Phase 4: UI panels**
- Header controls, scoreboard (with momentum and under-attack bars), lower third, intro overlay, commentary, command channel, war rooms, highlights, champions, legend, footer, keyboard shortcuts.
- **Done when:** a full season can be watched start to finish with everything updating. **STOP.**

**Phase 5: Broadcast polish**
- Narration templates with variety (B7.5), sound (B7.6), kill chain replay with Skip (B7.7), prediction game, season champion screen, save/load (B9.10).
- **Done when:** a season feels like an esports broadcast; reloading keeps the season. **STOP.**

**Phase 6: Phone and accessibility**
- Phone layout rules (B8), the full accessibility checklist (B10.4), reduced motion.
- Playwright phone test and screenshots.
- **Done when:** it works well at 360 px and passes the checklist. Report Lighthouse numbers. **STOP.**

**Phase 7: Reports, learning, stats, settings**
- After-action report with Markdown export, Learn page, Stats page, Settings, URL seeds and step mode (B9.1–B9.5, B9.7).
- **Done when:** I can share a seed link, open a report after a match, and read the Learn page. **STOP.**

**Phase 8: Veteran agents (self-play training, free, runs on my Mac)**
- `training/train.ts`: self-play training that runs on the CPU in Node. Use a simple, explainable method: an **evolution strategy** that tunes the planner and defender parameters (softmax temperature, exploration rate, value multipliers, threat thresholds, starting weights and doctrine weights). Each generation plays many seeded matches against the current Rookie baseline and the previous best. Keep the best, mutate, repeat.
- Explain the method to me in plain words before you build it, and give me a time estimate. Training must finish in under 30 minutes on a MacBook Air.
- Save the result to `public/models/veteran-agents.json` with a version number and the training settings. Add a `docs/TRAINING.md` with results (a win-rate chart over generations).
- Test: Veterans beat Rookies in at least 60% of 300 seeded matches (show me the actual number).
- **Done when:** the Agent mode setting works and the test passes. **STOP.**

**Phase 9 (stretch): Ollama commanders, local only, off by default**
- Only for people running the project on their own computer with Ollama installed (free). This never runs on GitHub Pages for visitors.
- If enabled in Settings and `http://localhost:11434` responds, a small model (for example `llama3.2:3b`) writes (a) each nation's doctrine speech at match start and (b) a 2-sentence match recap. Everything else stays template-based, so it never slows the game.
- The LLM only writes text. It never changes game decisions. Time out after 4 s and fall back to the templates. Sanitize the output (text only, length cap, escaped).
- Document the setup in the README, including the `OLLAMA_ORIGINS` setting needed for the browser to reach it.
- **Done when:** it works with Ollama running, and the game is unchanged with it off or unreachable. **STOP.**

**Phase 10: Launch**
- Deploy workflow to GitHub Pages; verify the live URL works on desktop and phone.
- `docs/ARCHITECTURE.md` with a Mermaid diagram (sim → events → render, UI, narration, sound, storage) and a short explanation of each part.
- README (B13). Record a 15–20 second GIF of a match (use Playwright to capture frames, or tell me how to record it on a Mac with free tools) and add screenshots.
- Social preview image and Open Graph tags.
- Final checks: `npm run check`, E2E, Lighthouse, balance. Tag `v1.0.0`.
- **Done when:** the live link works and the README is ready for recruiters. **STOP** and give me the links.

### B13. README requirements

Write the README for a recruiter skimming for 30 seconds and an engineer reading for 5 minutes:
1. Title, one-line pitch, **Live demo** link, GIF.
2. "What you are watching": 4–5 bullets.
3. "How the AI works": beliefs (opponent modeling), the planner score formula, exploration, defender threat response, doctrines and learning, self-play Veterans. Short, with the formula shown.
4. "Real security concepts": a table of the 12 techniques with MITRE IDs and the 6 defenses.
5. Tech stack and architecture diagram (link to ARCHITECTURE.md).
6. Engineering highlights: deterministic seeded sim, fixed time step, sim/render separation with an event bus, headless testing and training, performance techniques, accessibility.
7. Run locally (`npm install`, `npm run dev`), tests, training, optional Ollama.
8. Safety note: simulation only, educational.
9. Credits: "v0 prototype built with Claude; production version built with Claude Code", and my name with links (GitHub, portfolio https://barrientosgers.github.io/, LinkedIn placeholder for me to fill).
10. License: MIT.

### B14. Portfolio extras (write these into `docs/PORTFOLIO.md` at the end)

- A résumé bullet (one line, with numbers from the real results, for example the Veteran win rate, test count, Lighthouse score).
- A 3-sentence description for my portfolio site.
- A LinkedIn post draft (short, human, no hype words).
- A 60-second interview explanation: the problem, the design (sim/render split, determinism, opponent modeling), the hardest bug, and what I would do next.
- 5 likely interview questions about this project, with short answers.

### B15. If you get stuck

- If a test fails twice after your fix attempts, stop and explain what you tried.
- If a library does not work as expected, do not swap it without asking.
- If you notice the spec has a bug or a better idea, tell me and wait for my answer.
- Never delete my files or rewrite git history.

**First reply:** summarize this plan in 10 bullet points, list any questions, and wait for me to say "Start Phase 0".
