## 2026-11-29 — Level 4's lift skuas take two scout slots, eight birds each (builder, #1060)

**Context:** Antarctica's chain lift (5.5–9 s) pitches the car ~34° up, so every snowman is under the frame. The Director picked an arctic flier (#1060). Adding waves re-times every later wave, and growing a wave's count shifts every later enemy's seeded id: with two skua waves of 12 the pacing step's lift filled but a 3.5 s gap opened at 22 s, over the 3 s ceiling.

**Decision:** The 3rd and 4th scout waves (4 s and 7 s) became skua rings of 8 (`liftSkuas` in `LevelRegistry.ts`), the same weights and counts, so later waves keep their seconds and ids and `maxScore` stays 4530. Skuas fly off once seen like the crow (`SKUA_FLEE`) and follow the rider (`FOLLOWS_RIDER`).

**Consequences:** Pacing step (seed 1337): the lift's longest gap is 1 s (main: 2 s from 6.5 s), no-target share 26% as on main. A retune of level 4's roster should keep the skua slots on the lift.
