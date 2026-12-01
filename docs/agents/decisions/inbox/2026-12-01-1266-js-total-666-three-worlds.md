## 2026-12-01 — Total JS 648 → 666 KB gz for the Temple Guardian, the Storm Roc and level 10 (Director, #1266, #1270, #1272)

**Context:** `main` measures 648 / 648 KB gz (663 433 B) after level 9's ride and storm puffs. Three blocked PRs each need room: #1244 (level 8's Temple Guardian, ~4.7 KB gz on top of `main`, measured 666 768 B on its last merge), #1271 (level 9's Storm Roc, ~4.1 KB, 665 132 B) and #1268 (level 10's Haunted Mine slice, ~8.7 KB, 668 548 B). Each asked for its own raise against a `main` that kept moving, so each ask went stale within hours. All three land in chunks that load only on their own level; startup JS (322 / 323 KB gz) doesn't change.

**Decision:** one raise for all three: `jsTotalGzipKB` 666 (648 + 4.7 + 4.1 + 8.7 ≈ 665.5, plus slack). Whichever of the three PRs merges first carries the line; the others keep it. `startupJsGzipKB` and `jsLargestChunkGzipKB` stay. Any other world PR brings its own measured ask. The Roc should move onto #1244's shared `bossProjectiles` module once both have merged.

**Consequences:** the total is ~10 KB under where it was before #1232's three.js cut (676). A player still downloads only the worlds they ride; the startup budget guards first load.
