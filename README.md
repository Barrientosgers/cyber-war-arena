# Cyber War Arena

**Three AI nations attack and defend simulated networks. They learn, ally and betray, and every move teaches a real MITRE ATT&CK technique.**

### [▶ Live demo: barrientosgers.github.io/cyber-war-arena](https://barrientosgers.github.io/cyber-war-arena/)

![A match: three nations attack each other, then the winning kill chain replays](docs/media/demo.gif)

Free, static, runs in your browser. Everything is simulated: no real systems are attacked, no real malware is involved.

## What you are watching

- **Aurora, Ember and Nyx**, three AI nations, each with its own network (web server, laptops, file server, domain controller, crown jewels). The first to steal or lock a rival's crown jewels wins the match; seven matches make a season.
- **Real techniques.** Each move is one of 12 [MITRE ATT&CK](https://attack.mitre.org/) techniques. The Learn page explains each in plain English and how defenders stop it.
- **They learn live.** Nations remember what worked and what got caught, harden against what hurt them, and choose a new doctrine every match. The command channel shows what they are thinking.
- **Alliances and betrayal.** When one nation pulls ahead, the other two team up against it, share intel, and sometimes stab each other in the back.
- **Follow one nation.** Press _Follow_ on a scoreboard card and the camera favors that nation's attacks and defenses, a "FOLLOWING" frame marks it on the map, and the command channel shows only its thoughts.
- **A broadcast, not a dashboard.** Commentators (Rex and Dr. Lin), a kill chain replay after every match, an after-action report you can export, predictions you can make, and optional sound.

## How the AI works

No neural networks and no black boxes: small, readable models you can inspect in the Learn page.

1. **Opponent modeling.** Each nation keeps a _belief_ (0 to 1) of how well every rival defends against every technique. Beliefs start low (0.15) and move after each attack.
2. **A planner scores every possible move:**

   ```text
   score = pSuccess × value  −  riskWeight × pDetect  +  weightBonus × ln(weight + 0.01)
   pSuccess = baseChance × (1 − defenseEffect × belief)
   ```

   `value` depends on the goal (entry, lateral movement, exfiltration, ransomware), and `weight` is how well that technique has worked for this nation before (it grows on success and shrinks on failure or detection).

3. **Exploration.** 12% of the time it tries a random move so it can discover new things. Otherwise a _softmax_ over the scores picks a move: better moves are likelier but never certain.
4. **The defender reacts to threat.** It watches how far each rival has got. Calm: patch and set honeypots. When someone is deep inside: rotate credentials, segment the network, take backups, hunt. It gets stronger against whatever it catches.
5. **Doctrines and learning.** Every match each nation picks one of four doctrines (Blitz, Stealth, Fortress, Hunter), weighted by how well each has worked. After a match the loser hardens against the technique that beat it.
6. **Self-play Veterans.** An evolution strategy tuned 64 starting settings through thousands of seeded games, in under 13 minutes on a laptop. A Veteran wins **56.8%** of matches against two Rookies (luck alone: 33%), shown with its honest confidence interval and its misses in [docs/TRAINING.md](docs/TRAINING.md).

## Real security concepts

| Technique            | MITRE ID                                            | Stage            | What stops it                                                |
| -------------------- | --------------------------------------------------- | ---------------- | ------------------------------------------------------------ |
| Phishing             | [T1566](https://attack.mitre.org/techniques/T1566/) | entry            | Email filters and staff who report suspicious messages       |
| Exploit public app   | [T1190](https://attack.mitre.org/techniques/T1190/) | entry            | Fast patching and a web application firewall                 |
| Password spraying    | [T1110](https://attack.mitre.org/techniques/T1110/) | entry            | Multi-factor authentication                                  |
| Supply chain         | [T1195](https://attack.mitre.org/techniques/T1195/) | entry            | Verifying signed updates, watching vendors                   |
| Credential dumping   | [T1003](https://attack.mitre.org/techniques/T1003/) | lateral movement | Watching tools that touch login process memory               |
| Pass-the-hash        | [T1550](https://attack.mitre.org/techniques/T1550/) | lateral movement | Spotting odd machine-to-machine logins                       |
| Privilege escalation | [T1068](https://attack.mitre.org/techniques/T1068/) | lateral movement | Least-privilege accounts, new-admin alerts                   |
| Defense evasion      | [T1562](https://attack.mitre.org/techniques/T1562/) | utility          | Alerts when security tools stop reporting                    |
| Persistence          | [T1053](https://attack.mitre.org/techniques/T1053/) | utility          | Auditing new scheduled tasks and startup items               |
| Zero-day             | [T1203](https://attack.mitre.org/techniques/T1203/) | special          | Almost nothing; behavior monitoring may notice the aftermath |
| Exfiltration         | [T1041](https://attack.mitre.org/techniques/T1041/) | goal             | Alerts on large outbound transfers                           |
| Ransomware           | [T1486](https://attack.mitre.org/techniques/T1486/) | goal             | Offline backups: just restore                                |

**Six defenses** the nations use: _patch systems_, _threat hunt_, _deploy honeypot_, _segment network_, _rotate credentials_ and _make backups_. Each is explained on the Learn page, along with the four doctrines.

## Tech stack and architecture

TypeScript (strict), Vite, Canvas 2D, plain DOM and CSS, Vitest, Playwright, ESLint and Prettier. **No UI framework and no runtime dependencies** (about 42 KB of JavaScript gzipped). Fonts are self-hosted. The simulation, rendering, UI, narration, sound and storage are separate layers connected by a typed event bus; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the diagram and a tour of each part.

## Engineering highlights

- **Deterministic, seeded simulation.** Same seed, same war, always: tested by comparing full event logs, and by checking that saving, loading and continuing gives the same result as never stopping. Share a season with `?seed=1234`.
- **Fixed time step.** The sim advances in 1/60 s steps; speed controls only change how many steps run per frame, so 0.5× and 8× play the same war.
- **Sim/render separation with an event bus.** The sim has no DOM and no `Math.random`, so it also runs headless: one match takes about 1 ms.
- **Headless testing and training.** 167 unit tests, 41 end-to-end tests on the production build, a balance test that plays 43 seasons and enforces published targets (average match 30 to 50 s, no nation over 45% of wins, both win types occur), and an evolution-strategy trainer. Balance numbers were changed only after measuring the cause (see [docs/PROGRESS.md](docs/PROGRESS.md)).
- **Performance.** Lighthouse on mobile: 100 / 100 / 100 / 100 (Performance, Accessibility, Best Practices, SEO). 60 fps while a war runs; particles capped; the background grid drawn once and cached; the stage idles when nothing is happening.
- **Accessibility.** Keyboard control with visible focus, a text description of the canvas for screen readers (rate-limited so it does not chatter), a "reduced effects" mode that also follows the system setting, never color alone (letter badges), axe checks in CI, 44 px touch targets, no sideways scrolling from 360 px up.
- **Honest numbers.** The project spec asked for Veterans to win 60%; they plateau near 55%, so the test gate is 50% and the real result is documented, not rounded up.

## Run it locally

```bash
npm install
npm run dev          # the game at http://localhost:5173
npm run check        # lint, typecheck, unit tests, build
npx playwright test  # browser tests (first time: npx playwright install chromium)
npm run balance      # play 43 seasons and check the balance rules
npm run train        # train Veteran agents (about 6 to 13 minutes)
npm run evaluate     # test the Veterans on 300 held-out matches
```

### Optional: local AI narrator (Ollama)

This is a stretch feature for people running the game **on their own computer**. It is off by default, and the Settings switch only appears when the page is served from `localhost` or `127.0.0.1`, so it never runs for visitors of the public site.

What it does: a small local model writes each nation's one-sentence doctrine speech at the start of a match (shown in the command channel) and a two-sentence recap after a match (spoken by Rex). Everything else stays template-based. The model only writes text. It never changes game decisions, and the same seed still plays the same war with it on or off.

Setup (free, nothing leaves your computer):

1. Install [Ollama](https://ollama.com) and start it.
2. Download the model once: `ollama pull llama3.2:3b`
3. Run the game: `npm run dev`, open it, then Settings → **Local AI narrator (Ollama)**.

Notes:

- The game checks that Ollama answers on `http://localhost:11434` and that the model is installed, and tells you what is missing. When you switch it on, the model is quietly loaded in the background (the first load can take a few seconds).
- Each request times out after 4 seconds. If Ollama is slow, stopped or unreachable, the built-in text stays on screen and nothing breaks. Text that arrives after the next match has started is dropped.
- Output is cleaned before it is shown: tags, markdown and control characters are removed, speeches are capped at 200 characters and recaps at 320.
- **`OLLAMA_ORIGINS`:** Ollama's browser security allows pages from `localhost` and `127.0.0.1` by default, so `npm run dev` and `npm run preview` work without any setting. If you serve the game from a different address, allow it when starting Ollama, for example `OLLAMA_ORIGINS="http://my-machine:8080" ollama serve`. (On the Mac app, set it with `launchctl setenv OLLAMA_ORIGINS "http://my-machine:8080"` and restart Ollama.)

## Safety note

This is a game and a teaching tool. All attacks are abstract moves in a simulation; there is no exploit code, no real targets and no instructions for attacking anything. The text in the Learn page is written from the defender's point of view.

## Credits

The v0 prototype was built with Claude; the production version was built with Claude Code. Design, direction and review by **Gerson Barrientos** ([GitHub](https://github.com/Barrientosgers) · [Portfolio](https://barrientosgers.github.io/) · [LinkedIn](https://www.linkedin.com/in/gersonbarrientos/)).

MITRE ATT&CK® is a registered trademark of The MITRE Corporation; this project is not affiliated with or endorsed by MITRE. The original single-file prototype is kept in [`prototype/`](prototype/).

## License

[MIT](LICENSE)
