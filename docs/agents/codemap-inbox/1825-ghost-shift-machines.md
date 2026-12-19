Area: `src/levels/environments/` (row to extend; `biomes/mine/`). Corrects and extends `1411-ghost-shift.md`.

- The Ghost Shift is opted in by the level's `mechanics.ghostShift` (`biomes/mine/mechanics/ghostShift.ts`), not
  `environment.ghostShift`; not in Boss Rush, which still rides dark from the drift to the end with the cold lanterns out
  (`docs/levels/level10.md`).
- Pure `biomes/mine/ghostShift.hot.ts` (`ghostShift.test.ts`) holds the machines' per-frame rules: `stampLift` / `headPhase` /
  `stampLifts` (each stamp head's lift, two eighths apart), `cartAngle` / `cartYaw` / `cartPlaces` (the ghost carts on
  `CART_LOOP`), and `tickStampClock`, the stamp's one clock: the score's grid while it plays, the game's clock carrying on
  from the score's bar while it doesn't, and no pound on the frame the source switches. `Features.tsx` writes them into
  `machinesMaterial`'s `uCart` (vec4 a cart) / `uLift` (float a head), which replace `uAround` / `uStamp`.
- The stamp's beat with no score playing comes from level 10's score header (`ghostShift.ts` `scoreMeter`, pinned to the
  compiled score's bar), not literals. `ghostShift.ts` and `mineLayout.ts` use `track/setPieces.ts` `sampleAtOrAfter`.
