## 2026-12-21 — Lanternflies draw at x10, but spot, hop and hit figures stay at x7 (builder, #2141)

**Context:** At x7 the scouts drew ~12 px on the cave's back wall at 16 s. Taking every lanternfly figure to x10
(silhouette 74, hit radius 93, `HOP` ×10/7) also widens `maxReadableDistance`, so `bestSwarmSpot` sends swarms to far
walls (nothing shootable 6% → 7%, and #1187's first-group test fails).
**Decision:** `LANTERNFLY_SCALE` is 10. `ENEMY_SILHOUETTE.lanternfly` (52), `ENEMY_RADII.lanternfly` (65), `HOP` and
`SWARM_SPACING` keep their x7 values, so the bug is drawn larger but where it lands, how it hops and how it is hit
don't change. `review.json`'s `px` for lanternflies reads ×7/10 of what's drawn.
**Consequences:** Don't "fix" the silhouette up to the x10 figure without re-checking where swarms land
(`spawnPlacement.test.ts`' level 6 tests) and the level 6 ride review's nothing shootable.
