# e2e deaths(): the kill's own style (#1905)

- `src/effects/explosionPoolHandle.ts`: `explode(position, style, kill?)`; only `emitKill` (`src/entities/enemies/killPop.ts`) passes `kill = true`.
- `src/testing/e2eState.ts` `e2eDeaths.killStyle` / `deaths().killStyle`: the newest enemy kill's burst style. The smoke's death-effect check (`e2e/smoke.mjs`, "The kill's death effect (#29)") reads it instead of `lastStyle`, which any ambient burst (level 7's repair drone weld sparks, biome splashes) overwrites.
