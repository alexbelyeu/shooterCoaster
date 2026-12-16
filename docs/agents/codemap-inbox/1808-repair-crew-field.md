# #1808 Repair crew as a wave field (supersedes parts of 1613-repair-drones.md)

- `src/levels/LevelRegistry.ts` row: level 7's two billboard bot waves carry `repairCrew: 1` (`EnemyWave.repairCrew`); there is no `repairDrone` wave of its own (`LevelRegistry.test.ts` holds every level to it).
- `src/levels/scoring.ts` row: `freedBy` is now `addedBy` (a list of `EnemyGroup`s: what a wave's kills free, its repair crew and the bots the crew can rebuild) with `addedCount`; `computeMaxScore`, `scoreLimits.ts` and `useGameStore.test.ts` read them. `REPAIR.crew` names the drone type.
- `src/entities/spawning/` row: `EnemySpawner.tsx` `generateEnemies` gives a trackside wave's crew drones slots spread evenly through its own (`crewSlot`), placed with the wave.
- `src/entities/enemies/` row: a repair drone climbing out (`Repairer.leaving`) takes no job; its death style is `DEATH_STYLES.repairDrone` in `effects/deathStyles.ts`.
