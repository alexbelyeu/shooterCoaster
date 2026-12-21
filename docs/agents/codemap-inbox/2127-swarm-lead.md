# #2127: a wall swarm's lead groups

- `src/entities/spawning/spawnPlacement.ts` `placeWallSwarm`: `lead` (a wave's `swarmLead`, `src/types/level.ts`) gives the sizes of a swarm's first groups, the first landing with the wave; the rest split as before (`swarmGroups`). Level 6's scouts land seven at once on the cave's roof and the "Lanternflies!" swarm's first two groups are six strong (`swarmLead: [6, 12]`, members landed by the end of each), so 16 s and 18 s each have five lanternflies to shoot (`spawnPlacement.test.ts` "lead groups whole").
