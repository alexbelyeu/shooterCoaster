Area: `src/levels/environments/` (row to extend; `biomes/mine/`)

- Level 10's floor (#1840). `config.ts` `hallFloor` heaves into `rubble(x, z)` (`RUBBLE`: low swells up to 10 over
  `FLOOR_Y`, flat round the cart loop, the ore stamp and the spire, and along the drift's `lane`, so the ride keeps
  `TRACK_CLEARANCE` and the spurs' rails stay unburied; `mineFloor.test.ts`, `terrainNoise.test.ts`).
- Pure `mineFloor.ts` `floorDressing` (called by `mineLayout`, pushes onto `MineLayout.beams`): ore rubble, old rails on
  sleepers, leaning timber props and fallen beams on the rubble's swells (a site per 70-unit square), clear of the track, the
  lake and every floor-standing beam, all in the beams' instanced draw. `oreLumps` is shared with the carts' spilled ore.
