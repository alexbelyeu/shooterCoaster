# #1877 Level mechanics: level 1 on the registry

- `src/levels/environments/`: level 1's Ring the Bell is a registry mechanic (`biomes/themePark/mechanics/highStriker.ts`, `dayOnly`, `notInBossRush`; `mechanics.highStriker` on level 1's config). `LevelRide.highStriker` is gone, with its `BiomeEnvironment` / `BiomeFeaturesProps` prop; the Theme Park's Features no longer mounts `HighStriker`. The CODEMAP row's "Ring the Bell (#1368, `LevelRide.highStriker`)" now reads `mechanics.highStriker`.
- `src/levels/scoreSources/`: `ringTheBell.ts` counts the shells from `level.mechanics?.highStriker`; `api/_lib/levelLimits.test.ts` pins that the opt-in stays in the registry's own data.
