- `src/entities/bosses/bossSpecs.ts`: `HELICOPTER.endsRun` (#1720): level 7's run ends 2 s after the Helicopter's kill,
  whatever escorts are up. `src/levels/LevelRegistry.ts` level 7 adds `ESCORT_RING` at `ESCORTS_AT` (fight waves,
  `withWavesAt`), and `helicopterMotion.hot.ts` `HUB_LUNGE` opens the hub 2.5 s of each 3.5 (#1753).
