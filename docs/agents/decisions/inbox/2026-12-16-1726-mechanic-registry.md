# 2026-12-16 — Level mechanics register themselves (#1726)

**Decision:** a level mechanic is a module `biomes/<biome>/mechanics/<id>.ts` (file name = id) exporting `mechanic: LevelMechanic<'<id>'>` and adding its config type to `LevelMechanicConfigs` (`src/types/level.ts`) by `declare module '@/types/level'` declaration merging. Each world's `world.ts` gathers its folder with an eager `import.meta.glob`, so the code ships in that world's chunk; `LevelScene` picks what the level's `mechanics` lists (`runMechanics`: `dayOnly`, `notInBossRush`) and `BiomeEnvironment` mounts it after the Features.

**Why:** the five shared files every mechanic edited (level types, registry, `shared/types.ts`, `LevelScene`, `BiomeEnvironment`) were where approved PRs kept conflicting. Declaration merging keeps the level config typed with no shared line per mechanic; the file name as id keeps one source of truth. The cost: a tsconfig project that typechecks code reading a mechanic's config must include the `mechanics/*.ts` files (the new-world templates' does).

**Migration:** in batches per level, behaviour-identical (rule 7: the old per-mechanic props live beside the registry until their batch moves). First batch: level 4's `mammoth` and `shelfBreak`.
