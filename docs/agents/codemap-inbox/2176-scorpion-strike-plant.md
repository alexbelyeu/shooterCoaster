`src/entities/bosses/` — the Giant Scorpion plants its feet for each strike (#2176): when the windup starts, pure
`scorpionMotion.hot.ts` `plantStrike` fixes where it stands as [ahead, side] on the rider's flat look, stepped `PLANT_SIDE`
of the way in, and `holdPlant` re-lays that each frame on the look as it turns, followed at `PLANT_FOLLOW_TAU` (0.12 s) in
`GiantScorpion.tsx`, so the struck tail stays in the middle of the frame instead of scuttling on to its slot beside the
ride (level 2's tail window at 39.9 s went from 29% to 100% central in `boss aim`). Released at the strike's end, in the
stub phase, on a loop's flip (`LOOP_FLIP`) or where the planted spot is on the track (`perchClear`). Pinned by
`scorpionMotion.test.ts` "plantStrike".
