# One score band for every level (#1746)

**Context:** Alex scored up to 17k on level 4 against ~5k elsewhere (#1731). The ride review's model player (perfect aim,
3 hits/s, seed 1337) did not show it: its score by source (new `score …` line) read level 4 at 9,825 against a median of
~9,700 over the ten (L1 8,447, L2 ~11,190, L3 7,096, L4 9,825, L5 9,721, L6 8,420, L7 6,920, L8 9,750, L9 10,095,
L10 10,360), two thirds of it the combo's. A player who misses is what differs: the snowman family's hit spheres were
2.2× their models' reach (snowman 150 for a 68-unit model, scout 105 for 52, brute 180 for 113; a balloon's is 1.15×),
so nearly every shot near one hit, and snowmen (30) and brutes (50) were worth twice a flier, the richest pool of the ten.

**Decision:**
- Radii to ~1.15× the models' reach: snowman 78, scout 60, brute 130. Snowman 20 points (a scorpion's), brute 35 (a
  golem's). Level 4's `maxScore` 3880 → 3340.
- `src/levels/scoreBand.ts`: an aiming model player, each shot a normal miss of `AIM_MISS` 40 world units (it hits a
  55-radius enemy 3 times in 5), scores each wave member's points at its hit chance. `scoreBand.test.ts` holds every
  level within `SCORE_BAND` 0.5–1.6× the median level, and pins that level 4 as it was fails it.
- Band today: L1 0.59, L2 1.21, L3 0.54, L4 1.37 (was 1.83), L5 1.29, L6 0.89, L7 0.75, L8 1.35, L9 0.95, L10 1.05.
  The floor is 0.5, not the issue's 0.6: level 3's jellyfish (40) and flying fish (35) put it at 0.54 and level 1's
  balloons at 0.59, both small targets a player reads as fair. Level 5 (#1732, ~8k) sits at 1.29, in the band.
- The Yeti's snowball: shot down it pops "Dodged!" (`YETI_SNOWBALL.label`); let by, it splats and breaks the combo,
  as a brute's thrown snowman already did.

**Consequences:** A new enemy's hit radius or score that lifts its level past 1.6× the median fails `npm test`. The
model ignores range and the combo; a level whose targets come much nearer or farther than others' can read wrong.
