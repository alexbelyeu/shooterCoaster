# #1343: the scorpion and the snow family to the enemy style

- `src/entities/enemies/` (Desert, Antarctica): the scorpion's shell is one painted body (`desertEnemyAssets.ts`
  `SCORPION_GEO`) whose eight legs step in two alternating sets in the shell material's vertex shader (`aLeg`: hip +
  gait; the clock `SCORPION_SCUTTLE`, set by each `Scorpion.tsx` every frame); its hit flicks the tail. The snow family
  (scout, snowman, brute) is built by `arcticEnemyAssets.ts` `snowFamily` (`SNOWMAN_SCOUT_GEO`, `SNOWMAN_GEO`,
  `SNOWMAN_BRUTE_GEO`: snow, coal face and buttons, carrot, navy scarf, a hat per size) with shared twig arms, all in
  `SNOWMAN_MAT` (its snow lifted by a vertex-colour-keyed emissive patch); `SNOWMAN_BODY_GEO` is the plain snowballs the
  Ice Cave freezes. Hit reaction `snowFamily.ts` `snowWobble`; triangle caps pinned in `SharedEnemyAssets.test.ts`.
- `src/entities/bosses/bossProjectile.hot.ts` `aimPoint` (moved from `bruteThrow.hot.ts`): where a lob aims beside the
  camera, for the boss projectiles, the Storm Roc's bolts and the brute's throw (`BRUTE_THROW.lob`, a `LobFlight`).
