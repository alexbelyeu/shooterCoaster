## 2026-12-04 — Shared JS 514 → 524 KB gz (total 783 → 793) for the sound revamp (Director, #1514, #1517, #1522)

**Context:** Steering #1430 (epic #1432) gives every world its own instruments, SFX and ambience. That code lives in the
lazy audio chunks (`synth`, the arcade bake and engine), which count as **shared** JS under #1509's split, not as a world's
chunk. Shared JS had ~4 KB of room (main 509.8 vs 514). The sound designer measured the revamp's pieces: the world palette
for levels 2–6 (#1435, +1.3 KB, #1514), the palette for levels 7–10 (#1513, ~+1.5 KB), per-world guns, hits and kills (#1445,
+2.5 KB, #1517) and the ambience beds (#1446, +3.8 KB, #1522): ~9 KB in all. None of it touches startup (a few dozen bytes of
pure data at most). The only cut on offer is dropping the instruments and sounds #1430 asks for.

**Decision:** `sharedJsGzipKB` 514 → 524 (the ~9 KB above plus the ~1 KB drift room left after it), and `jsTotalGzipKB`
783 → 793 to stay their sum (`bundleBudgets.test.ts`). Startup (321) and the world budgets are unchanged.

**Consequences:** #1435, #1445, #1446 and #1513 each fit on their own measure once this merges (merge `main`, re-run
`npm run check:bundle`). #1447 (each world's own cues) and the nine rescores are mostly score data and recipes; if one goes
over, it files the same kind of ask with its measure. Code in the audio engine is still shared spend: a per-world recipe
table that grows past a few KB should move into that world's chunk rather than raise this again.
