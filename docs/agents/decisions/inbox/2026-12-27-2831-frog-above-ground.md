## 2026-12-27 — Level 8's frog sits higher on his pad and his tongue unrolls aside (builder, #2831)

**Context:** At `clear` 50 (#2655) his path runs as low as 31 units over the ground, since smoothing the path cuts below `clear`, so his pad and the end of his tongue were in the hillside for much of the fight. Keeping all of him well over the ground (120) puts him over the top of the screen.
**Decision:** `clear` is 60, his pad sits 27 units higher under a squatter body, and rides up his belly over the ledge before the gorge. His tongue is half as long and swings aside as it unrolls.
**Consequences:** A longer or straighter tongue, a lower pad or a smaller `clear` puts them back in the ground: `biomes/jungle/champion.test.ts` fails.
