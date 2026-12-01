## 2026-12-01 — Total JS 637 → 648 KB gz for level 8's Temple Guardian and level 9's slice (Director, #1245, #1222)

**Context:** #1189's three.js registration cut (#1232) took 41 KB gz off and reset `jsTotalGzipKB` to what `main` measured then, 637. That wiped out the room the 676 raise (#1213) had left for level 9's slice, so both blocked worlds now fail by about 2 KB: #1244 (the Temple Guardian, 639 KB gz on today's main, all in `world-jungle`) and #1197 (Sky Harbour, ~8 KB over its old base: the `world-sky` chunk plus shared shaders). `main` itself measures 637 / 637 today. Startup JS (321 / 323) is untouched by either: both land in chunks that load only on their own level.

**Decision:** `jsTotalGzipKB` 648: 637 + 2 (guardian, measured) + ~8 (sky slice, from #1222) + ~1 slack. Nothing else changes: `startupJsGzipKB` and `jsLargestChunkGzipKB` hold. Level 10 and level 9's boss bring their own measured ask.

**Consequences:** The total is still 28 KB under where it stood before #1232. A world's cost is in its own lazy chunk, which a player downloads only when they ride it; the startup budget is the one that guards first load.
