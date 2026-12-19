## 2026-12-19 — world-mine stays at 30 KB; the mine floor fits by trimming (Director, #1988)

**Context:** PR #1989 (#1840, level 10's dressed floor) measures world-mine 31.1 KB gz against 30, ~1.1 KB over, and asked
for 30 → 32. The same day #1982 raised mine 29 → 30 for the Ghost Shift and said the next mine set piece that doesn't fit
gets a trim first, not another raise (it would be the fifth: 25 → 28 → 29 → 30). The floor is dressing, not a mechanic, and
its new pure module alone is ~1.4 KB gz.

**Decision:** Refused. `worldChunkGzipKB.mine` stays 30 and `jsTotalGzipKB` 826. #1989 fits under 30 KB itself, in this
order: tighten `mineFloor.ts` (table-driven placement, fewer distinct piece kinds, shared helpers with `mineLayout`);
trim existing mine-chunk code it touches (duplicate GLSL snippets, dead branches, the #1825 pure stamp/cart rules once
merged); only then drop parts (puddles and heaps ~0.6 KB, then the floor material ~0.3 KB). Relief and the beam-instanced
rails, timbers and rubble are the parts to keep.

**Consequences:** The mine chunk's room is now earned by trims. Any later level 10 build issue whose PR doesn't fit carries
its own trim in the same PR; the Director raises mine again only with a measured trim already on `main`.
