# #1904 Stare rats drawn larger

- `src/levels/LevelRegistry.ts` row: level 6's stare rats wear `STARE_RAT_LOOK` (`scale` 3, `formationSpread` 1.5) and sit at `STARE_RAT_SPOTS` 690 / 740 ahead: at their own size they were ten-pixel flecks ~850 units out in her stare's view.
- `src/entities/spawning/` row: `EnemyWave.scale` (`types/level.ts`) draws a formation wave's members, and their hit spheres, at that share of their size (`EnemySpawner` passes it as `Placed.scale`); `Rat.tsx` scales its feet lift and footprint with it, so a larger rat stands on the mats.
