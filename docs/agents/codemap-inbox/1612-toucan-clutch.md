# #1612 — level 8's toucans carry spider clutches (carries-another)

- `src/entities/enemies/`: a formation toucan wave's first `EnemyWave.carriers` toucans each carry a spider clutch
  (`EnemySpawner` sets `carries` on them; `Toucan.tsx` `CarryingToucan`). Pure rule `toucanCarry.ts` (`CLUTCH`: swarm 3,
  Burst! 30 over the clutch's spider points, Dropped! 10 over the toucan's; `clutchCount`; the shared `Carry` state) and
  per-frame `toucanCarry.hot.ts` (`steerCarrier` flies the run across the view to over the rails `lead` 2.5 s of ride ahead,
  `clutchStep` its fall / hatch / fall-away, `swarmPoint` the hatched spiders on the rails), pinned by `toucanCarry.test.ts`.
  `FlapBird` takes `steer` (flies it instead of its own flight; its slip away waits), `onHit` and `killBonus`. The clutch
  and its swarm are mounted with the bird and counted in through `splitEnemy`; the swarm is `TempleSpider.tsx`
  `HatchedSpider`; the clutch model is `jungleEnemyAssets.ts` `CLUTCH_GEO` on the spider's material.
- `src/levels/scoring.ts` `clutchScore` counts every clutch burst in `computeMaxScore`; `scoreLimits.ts` adds the swarm to
  `maxKills` and the burst and Dropped! kills to `maxKillPoints`.
