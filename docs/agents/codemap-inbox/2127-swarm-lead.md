# #2127: a wall swarm's lead groups and scale

- `src/entities/spawning/spawnPlacement.ts` `placeWallSwarm`: `lead` (a wave's `swarmLead`, `src/types/level.ts`) gives the sizes of a swarm's first groups, the first landing with the wave; the rest split as before (`swarmGroups`). Level 6's scouts land seven at once on the cave's roof and the "Lanternflies!" swarm's first two groups are six strong, so 16 s and 18 s each have five lanternflies to shoot (`spawnPlacement.test.ts` "lead groups whole").
- `EnemySpawner.tsx` passes a wave's `scale` to wall swarm members too, not only formations: level 6's lanternflies are drawn and hit at `LANTERNFLY_WAVE_SCALE` (1.4, `LevelRegistry.ts`; `LevelRegistry.test.ts` "only formation and wall swarm waves are drawn at a scale").
