Area: `src/levels/environments/` (row to extend; `biomes/mine/`)

- Level 10's Ghost Shift (#1411), opted in by `environment.ghostShift` (not in Boss Rush). Pure `biomes/mine/ghostShift.ts`
  (`ghostShift.test.ts`): the bell at the drift's end (`mineLayout.ts` `shiftBell`), a front running down the line at
  `GHOST_SHIFT.lead` times the car's pace, the cavern's cold lanterns (`shiftLanterns`) each catching as it reaches them,
  every other one a `breakOut` slot for the level's "Shift's On!" ghost lanterns (`shiftGhosts`, the biome's `breakOut`),
  and each machine's start (`machineStart`).
- `mineMaterials.ts` `lanternMaterial` / the points' `aCatch`: a cold lantern is dark until `uShift` (the rider's arc distance)
  passes its catch, then ghost green. `Features.tsx` drives the cart loop (`CART_LOOP`, ghost carts with a skeleton aboard)
  and the ore stamp (`ORE_STAMP`, on the score's beat via `musicGrid`), sfx `shiftBell` / `stampPound`.
- `mineTrack.ts`: the dark section now runs from the drift's foot to the run's end, so every bat wave after it is `echo`.
