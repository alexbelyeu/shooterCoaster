## 2026-12-02 — The #179 trackside list is `scatter: 'trackside'` in `ENEMY_PLACEMENT` (Builder, #294)

**Context:** the #179 entry ("Ground enemies are placed beside the track") names `placedBesideTrack` in
`spawnPlacement.ts` and `pickSpawn`. Since #293 the per-enemy rule lives in one table, `ENEMY_PLACEMENT`
(`src/entities/spawning/enemyPlacement.ts`), and `placedBesideTrack` had no production caller; #294 deleted it.
**Decision:** an enemy is placed beside the ride when its `ENEMY_PLACEMENT` rule has `scatter: 'trackside'`
(every ground enemy, and the sea enemies that should float beside the ride). That field is the one source.
**Consequences:** read #179's `placedBesideTrack` as `scatter: 'trackside'`: a ground enemy that should be in the
player's face gets that rule, not a wider scatter band; taking it away brings back the "nothing to shoot" ride
(`enemyPlacement.test.ts` fails a ground enemy without it).
