# #2141: what size each shootable enemy reads at

- `src/testing/hooks/sight.ts` `readSight`: `pxByType` gives each shootable enemy's `ENEMY_SILHOUETTE` on screen (CSS px), by type, smallest first; `scripts/rideReview.mjs` writes it to every `review.json` timeline row as `px`. It is the readability measure's own size, so it runs large for an enemy drawn folded (level 6's lanternflies: 25–38 px by it at 16 s, ~8–15 px as drawn, #2141).
