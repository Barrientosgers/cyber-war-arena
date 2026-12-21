# Portfolio notes: Cyber War Arena

Everything here uses numbers I measured. If you re-run the project and a number changes, change it here too. Do not round a number up.

## Résumé bullet (one line)

- Built Cyber War Arena, a deterministic multi-agent cyber-war simulation in TypeScript (Canvas, no UI framework, 41 KB JS gzipped) with opponent-modeling AI nations and evolution-strategy self-play training (trained agents win 56.8% of matches vs. 33% by chance); 159 unit and 39 end-to-end tests, Lighthouse 100/100/100/100, deployed free on GitHub Pages.

Shorter version: _Built a seeded, fully testable multi-agent security simulation (TypeScript, Canvas) with self-play-trained AI agents; 198 automated tests, Lighthouse 100 across the board, live on GitHub Pages._

## Portfolio site description (3 sentences)

Cyber War Arena is a browser game where three AI nations attack and defend simulated networks, using 12 real MITRE ATT&CK techniques, while commentators narrate like an esports broadcast. The nations model their opponents, learn from every match, form alliances and betray each other, and a second set of "Veteran" nations were trained by evolution over thousands of self-play games. It is a static site with no framework and no runtime dependencies, built around a deterministic simulation that also runs headless for testing and training.

## LinkedIn post draft

> I built a game where three AIs fight a cyber war, and I used it to learn how attacks and defenses really fit together.
>
> Aurora, Ember and Nyx each have a small network to defend and a rival's crown jewels to steal. Every move is one of 12 real MITRE ATT&CK techniques, and after each match you can read a report that explains what happened and how a defender would have stopped it. When one nation pulls ahead, the other two team up against it, and sometimes betray each other.
>
> The part I enjoyed most was the engineering. The simulation is seeded, so the same seed always plays the same war, which made it easy to test and to train. I trained a second set of agents by self-play, and they win about 57% of matches against two untrained ones (luck would be 33%). The spec I was following asked for 60%. They did not get there, so I wrote down the real number instead.
>
> It is free to play in the browser, and everything in it is simulated.
>
> Play it: https://barrientosgers.github.io/cyber-war-arena/
> Code: https://github.com/Barrientosgers/cyber-war-arena
>
> I built it with Claude Code, and I reviewed and approved every phase.

(Add a screenshot or the GIF from `docs/media/demo.gif`. Read it once out loud before posting, and change anything that does not sound like you.)

## 60-second interview explanation

**The problem.** I wanted a project that shows I can build something complete and measurable, not just a UI. I picked a cyber war between AI agents, because it mixes simulation, AI, security knowledge and a polished front end.

**The design.** The most important decision was separating the simulation from everything you see. The simulation is plain TypeScript with a seeded random generator and a fixed 1/60-second step, and it only emits typed events. The canvas renderer, the sound, the commentary and the stats are all listeners on that event bus. That gave me three things: the same seed always gives the same war, so I could write real regression tests; I can run a match in about a millisecond without a browser, so I could train agents; and speed controls just change how many steps run per frame.

**The AI.** Each nation keeps beliefs about how well its rivals defend against each technique. A planner scores every possible move as chance of success times value, minus risk, plus a bonus for what has worked before, then picks with a softmax and explores 12% of the time. The defender reacts to how far a rival has got. For the trained agents I used an evolution strategy over 64 settings, validated on seeds it never trained on.

**The hardest bug.** After I ported the prototype, matches averaged over two minutes instead of 35 seconds, and I could not tell if my port was wrong or the original design was. I ran the prototype's own code headless with the same seeds: it had the same problem, 130 seconds against my 122. So the cause was the design: defenders learned faster than attackers could break in. I tested each rule in isolation and found two numbers that mattered (how often a defender acts and how fast learned defenses fade), and fixed the balance across four different seed sets.

**What I would do next.** A spotlight mode that follows one nation, per-technique "what the defender saw" views for teaching, and training in a setting where the alliances against the leader are part of what the agents learn, since that is why they stall near 55%.

## Five likely interview questions

**1. Why keep the simulation separate from the rendering?**
So the rules are deterministic and testable without a browser. The sim has no DOM and no `Math.random`, and only publishes events. That is why I can replay a seed exactly, save and load a game and continue identically, and run thousands of matches per second for training.

**2. How do you make a game deterministic, and how do you test it?**
One seeded generator (mulberry32) that the rules use for every random choice, a fixed time step so frame rate cannot change results, and state that is plain JSON. Narration has its own generator so choosing a phrase never shifts the sim's random sequence. Tests compare full event logs for the same seed, and check that saving at any point and continuing gives the same log as never stopping.

**3. How does the AI decide what to do?**
Each nation keeps a belief (0 to 1) of how well each rival defends against each technique. For every possible move, it computes chance of success times the value of the goal, subtracts a risk term for being detected, and adds a small bonus for techniques that worked before. A softmax picks among the scores, so better moves are likelier but not certain, and 12% of the time it explores randomly. After each attack, beliefs and technique weights update from the result.

**4. How did you train the Veteran agents, and how do you know it worked?**
An evolution strategy: mutate a list of 64 starting settings, play every variant on the same seeds against two untrained nations, move toward the best quarter, repeat for 80 generations. Training and testing use different seeds. The result on 900 fresh matches was 56.8% (plus or minus 3.2) against a 33% baseline, with an untrained control at 28.7%. I also report what did not work: the spec's 60% target was not reached, and Veterans make matches a little shorter. I documented both instead of hiding them.

**5. What did you do about accessibility and performance?**
A canvas is invisible to screen readers, so the stage has a live text description (updated only when it changes, so it does not chatter). Everything works by keyboard, there is a reduced-effects mode that also follows the system setting, nations are never told apart by color alone (letter badges), axe runs in the tests, and touch targets are at least 44 px. For performance I cache the background grid, cap particles at 400, and idle the stage when nothing is happening. Lighthouse on mobile scores 100 in all four categories, and the whole app is about 41 KB of gzipped JavaScript.
