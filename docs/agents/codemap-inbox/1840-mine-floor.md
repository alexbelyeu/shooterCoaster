Area: `src/levels/environments/` (row to extend; `biomes/mine/`)

- Level 10's floor (#1840). `config.ts` `hallFloor` heaves into `rubble(x, z)` (`RUBBLE`: low swells up to 10 over
  `FLOOR_Y`, flat round the cart loop, the ore stamp and the spire, and along the drift's `lane`, so the ride keeps
  `TRACK_CLEARANCE` and the spurs' rails stay unburied; `mineFloor.test.ts`, `terrainNoise.test.ts`).
- `mineMaterials.ts` `floorMaterial` is the mine's `createTerrainMaterial`: the terrain's Phong, darker and glossier in
  wet patches, paler where spoil lies and up the swells.
- Pure `mineFloor.ts` `floorDressing` (called by `mineLayout`, results in `MineLayout.beams` / `heaps` / `puddles`):
  rubble, old rails on sleepers, timber props, fallen beams, spoil heaps and puddles beside the ride, clear of the track,
  the lake, the machines and every floor-standing beam. Rails, timbers and rubble ride the beams' instanced draw; heaps and
  puddles are baked into the cave shell's draw (`caveShell.ts` `buildFloorPieces`, lit like the rock, puddles glinting
  with the lanterns' light), which now drops its faces under the floor, so the floor adds no object or draw call.
