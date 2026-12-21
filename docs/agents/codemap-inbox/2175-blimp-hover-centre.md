`src/entities/bosses/`: the Golden Blimp's hover crosses the view with the middle of its balloons still up, not its hull's
tail (pure `blimpFlight.hot.ts` `balloonsLeftX`, `hoverAnchor`'s `centre`, eased in `GoldenBlimp.tsx`); on the tow, phase 0
centres halfway from `BALLOONS_X` to it (#2175, `blimpFlight.test.ts`). Level 1's last two Vs before the Runaway Wheel sit at
`FINAL_VS` in `LevelRegistry.ts`, over the straight before the bend at ~31 s.
