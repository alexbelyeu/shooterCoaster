## 2026-12-20 — world-volcanic budget 29 -> 30 KB for level 5's caldera light; no shared JS raise (Director, #2107)

**Context:** #2098 (P1, from Alex's playtest #1732: no black void round the Magma Titan's fight) adds ~373 B gz to
`world-volcanic` (29,470 of 29,696 B on main; branch 29,843 B): the Overflow's lake lighting the slopes, the caldera
glow and the cone's flood shader, already hand-minified. It also adds ~70 B to shared JS (a volcanic `dusk` entry in
`atmosphere.ts`), and main's shared JS measures 528.0 KB against `sharedJsGzipKB` 528.
**Decision:** raise `worldChunkGzipKB.volcanic` to 30 KB and `jsTotalGzipKB` 830 -> 831 (their sum, `bundleBudgets.test.ts`):
the fight is the level's finale and the cost lands in a lazy chunk only level 5 loads. **No shared JS raise**, as on
2026-12-18 (#1948): shared JS is what every player downloads, and the builder searched only the volcanic chunk for cuts.
#2098 funds its ~70 B from shared JS itself (a behaviour-neutral trim anywhere in the shared chunks, or the caldera's
look supplied from the volcanic chunk if that costs shared JS less than the table entry).
**Consequences:** ~0.85 KB volcanic headroom after #2098. Shared JS stays 528; the next shared ask is answered the same way.
