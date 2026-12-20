# Training the Veteran agents

Rookie nations start every game knowing almost nothing and learn as they play. A **Veteran** is a nation whose starting settings were tuned by thousands of practice games. This page explains how, in plain words, and gives the real numbers.

![Veteran win rate during training](media/training-curve.svg)

## The idea: evolution strategy (self-play)

1. Write a nation's tunable settings as one list of numbers (a **genome**, 64 numbers).
2. Make 20 slightly different copies by adding random noise.
3. Play each copy in many seeded games against two Rookies (70% of the score) and against the best nation found so far (30%).
4. Keep the best quarter (the "elites") and move the average genome toward them, giving more weight to higher ranks.
5. Shrink the noise a little (x0.97 per generation) and repeat for 80 generations.
6. Every 5 generations, test the current average on fixed games it has never trained on, and keep the best checkpoint.

All copies in a generation play the same seeds, so a copy wins because of its settings, not its luck. One simulated match takes about 1 ms, so a full run is 6 to 13 minutes on this Mac (limit: 30).

## What can change, and what cannot

Only the AI's _choices_ are tuned: planner settings (exploration, risk, how much it values each goal, zero-day odds), defender settings (when to panic, how to respond), starting attack weights, starting defense-action weights, doctrine weights, and the experience genes below. **Game rules, timings and success chances are never touched**, so Rookies and Veterans play the same game.

**Experience genes** (starting defense levels against each technique, and starting guesses about rivals' weak spots): a Veteran is a nation that already lived through many seasons, and nations already keep what they learn between seasons. These 22 numbers gave about +4 points (56.8% vs 52.9% on 900 fresh matches).

## Results

Test: one Veteran against two Rookies, the seat rotating each season. Luck alone gives 33%.

| Run             | Genes  | Seasons per eval | Time  | Held-out 300       | Fresh 900          |
| --------------- | ------ | ---------------- | ----- | ------------------ | ------------------ |
| 1               | 42     | 24               | 278 s | 48.0%              | 52.7% (+/-3.3)     |
| 2               | 42     | 60               | 385 s | 52.3%              | 52.9% (+/-3.3)     |
| **3 (shipped)** | **64** | 60               | 748 s | **52.3% (+/-5.7)** | **56.8% (+/-3.2)** |

- **Rookie control** on the same 300 matches: 28.7% (+/-5.1).
- The "best validation 61.7%" printed during run 3 is biased upward (it is the best of many checks), so it is not the result.

### The 60% target was not reached

The spec asked for at least 60%. The curve flattened around 55%. A likely reason: when one nation pulls ahead, the other two form alliances against the leader, so a strong Veteran is deliberately pulled back. We agreed to gate the automated test at **50%** and report the real numbers here. `npm run evaluate` prints the same comparison.

## What the Veteran learned

Largest shifts from the Rookie defaults: it values ransomware and credential attacks much more (start weights 0.8 to 2.6, ransom belief 0.15 to 0.71), prefers the Hunter doctrine (weight 1 to 2.75), uses zero-days more often (0.3 to 0.81), sets honeypots far more (1.3 to 3.15), backs up less in emergencies (3 to 0.89), and starts with hardened defenses against exploit, phishing and supply-chain attacks (0.05 to 0.35).

## Side effect: shorter matches

With three Veterans, matches average about 29 s (target 30 to 50 s); one match in one 43-season check ran 191 s. All other balance checks pass (no nation over 35%, every doctrine over 18%, both win types, alliances in 98 to 100% of seasons). Rookie mode is unchanged (mean 35 s). We accepted this; Veteran mode is optional and plays a little sharper.

## Re-running it

```bash
npm run train                              # about 6-13 min; writes the model, the curve JSON and the chart
npm run evaluate                           # 300 held-out matches, Veteran vs Rookie control
npm run balance -- 1000 43 veteran         # balance check with three Veterans
npx tsx training/chart.ts                  # redraw the chart from docs/training-curve.json
```

The model is `public/models/veteran-agents.json`. The game only downloads it when you switch Settings to Veteran agents (or open a `?agents=veteran` link).
