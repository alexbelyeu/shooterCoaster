Area: `src/levels/environments/` (row to extend)

- The clouds part from the jump's landing (#1400) on a level that opts in (`environment.cloudParting`, level 9). `LevelScene` times it from the running ride by pure `shared/partingTimes.ts` and passes it to the Features as `cloudParting`.
- Pure `cloudParting.ts` (the hole's ragged edge, its radius on the ride's t, and `tearsNow`, the roar and shake only as it opens in play; `cloudParting.test.ts`), cut by `cloudSea.ts` (`CLOUD_HOLE`).
- The world below is one plane two kilometres down (`GroundBelow.tsx`, its texture painted by pure `groundBelow.ts`); the tear's roar is `cloudTear` (`arcade/recipes.ts`).
- Cut all three and it drifts over the helix, its crates fall past the car as targets and four raiders bail out (`joinEnemy`) as the hold opens.
