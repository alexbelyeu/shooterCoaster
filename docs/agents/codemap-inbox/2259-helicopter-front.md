# #2259 level 7: the Helicopter in front, the lull before it

- `src/entities/bosses/`: `helicopterMotion.hot.ts` `climbOutHeight` caps how far `climbFloor` lifts the Helicopter over its place in the frame (`CLIMB_OUT.lift`), so its hub stays in the middle of a level look at the climb's foot; its drop-in starts `HELI.dropLead` before it arrives, the tell's beam coming down with it. Pinned by `helicopterMotion.test.ts`.
- `src/levels/LevelRegistry.ts` level 7: `STRAGGLERS` (a pair of drones) at 36, 37 and 38 s fill the lull between the last ring and the Helicopter; the rings at 29, 31 and 33 s are two drones shorter for them, so the roster's count and maxScore are unchanged.
