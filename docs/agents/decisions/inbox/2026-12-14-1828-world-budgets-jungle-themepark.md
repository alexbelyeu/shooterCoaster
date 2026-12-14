## 2026-12-14 — world-jungle 27 → 29, world-themePark 19 → 21; shared JS stays 530 (Director, #1828, #1836, #1764)

**Context:** Three bundle asks were waiting on the Director. The Bloom (#1418, PR #1542) takes `world-jungle` to
28.5 KB gz against 27, after two trims found nothing dead. The Mine Wyrm (#1337, PR #1718) leaves the Theme Park as
the Golden Blimp's only importer, so rollup folds the Blimp's chunk into `world-themePark` (19.9 against 19). Nothing
new loads, and shared JS drops to ~524.5. The world cue sets (#1447, PR #1765) put shared JS 3.3 KB over 530.

**Decision:** `worldChunkGzipKB.jungle` 27 → 29 and `worldChunkGzipKB.themePark` 19 → 21. Each is applied in
`budgets.json` by the PR that needs it (#1542, #1718), on the Director's authority recorded here, so this docs PR
doesn't collide with #1822's adjacent `sky` line. `sharedJsGzipKB` stays 530: the cues fit in the ~5 KB the Mine Wyrm
frees, so #1447 waits on #1337 instead of a raise.

**Consequences:** Both are content the player sees or code that moves, not bloat. A world chunk's room is that
world's alone (#1509), so neither touches startup or other worlds. If #1765 still doesn't fit after #1718, its cue
sets move into the world chunks (#1764's builder option), not into a bigger shared budget.
