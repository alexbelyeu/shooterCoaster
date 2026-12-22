## 2026-12-22 — Level 10's bats are drawn 1.5x bigger but hit, placed and dropped as before (Builder, #2324)

**Context:** the bats were 18 px dark shapes on lit purple rock. Widening their hit radius with the model lifted the median level's modelled score enough to push level 3 out of `SCORE_BAND`, and their longer readable range kept 57 bats alive at the Wyrm's defeat, not 38, bunching four to an aim circle.
**Decision:** `ENEMY_RADII.bat` stays 55, and `BAT_READS_FROM_PX` is 18 px, which is the old readable distance at the new size.
**Consequences:** difficulty is unchanged and a spread wing's tip reaches past the hit circle. Raising the radius means retuning the score band; dropping `BAT_READS_FROM_PX` brings the distant bats back into the boss fight.
