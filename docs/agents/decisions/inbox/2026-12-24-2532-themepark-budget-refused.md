## 2026-12-24 — world-themePark stays at 25.5 KB: the night shells fund themselves (Director, #2532)

**Context:** #2510's firework shells for level 1's Night Ride put `world-themePark` at 26,270 B gz against 26,112 (main
26,078), 158 B over after the builder's own trims. #2116 made that chunk's December raise its last for M4, and #2203
allows another only for something players see that a trim can't cover.
**Decision:** Refused. `worldChunkGzipKB.themePark` stays 25.5 and `jsTotalGzipKB` is unchanged. The Director built the
trims on the shells' branch: 26,090 B with all three pairs of shells kept. The cuts are in `effects/Fireworks.tsx` and
`effects/fireworks.ts` (three uniforms that never change become constants, clamps that only touched invisible points go,
and the ring burst uses the camera's right and up instead of building its own plane), plus the shells' visits written as
tuples. The patch is in #2532. Dropping the second pair of shells saves only 20 B, so it isn't worth doing.
**Consequences:** About 20 B of themePark room after the shells: the next thing in that chunk names its cut first. The
ring's sparks start at a different angle round the same circle; that angle was already random.
