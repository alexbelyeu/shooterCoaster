## 2026-12-24 — After the ending, any finished ride takes a house rule (builder, #2516)

**Context:** the Daily Run's five rules (#2417) already work on every world. Someone who has seen the ending may now call one on any ride they have finished.
**Decision:** it is a campaign run with a `rule`, not a new mode, so every rule runs on the daily's own code.
- It keeps one best per level and rule, on this device. It never writes the campaign's best, stars, medals, ghost or boards, and rides without the level's ghost.
- One rule at a time: calling one turns the Night Ride switch off, and the switch drops the rule. The night rule is a Night Ride with its own best, its night sight included (#2510).
- The pick lasts one visit to the level select. Replay keeps it; Next and Levels drop it.
- `lastLevel` still moves, so the level select opens on the ride just ridden.
- The share line and card name the rule, since the score isn't a campaign score.

**Consequences:** the picker offers `DAILY_RULES`, which is frozen from 1 January. A rule for called rides alone needs its own list. Anything new that reads `mode === 'campaign'` to write progress must check `calledRule` first.
