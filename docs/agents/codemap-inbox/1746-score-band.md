- `src/levels/scoreBand.ts` (#1746): the aiming model player's score per level (`modelScore`, `hitChance`, `AIM_MISS`) and
  `SCORE_BAND`; `scoreBand.test.ts` holds every level within 0.5–1.6× the median level.
- `scripts/rideReview.mjs`: prints the run's score by source (`runTally.scoreBy`, filled by `src/testing/hooks/combat.ts`:
  kills, combo, boss, each popup label, shatters, set-piece bonuses) and takes `--hits <n>` for a weaker model player.
- `src/entities/bosses/bossProjectiles.ts`: `BossProjectileKind.label` labels a shot projectile's popup (the Yeti's "Dodged!").
