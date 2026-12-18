## 2026-12-18 — World chunk raises for six finished PRs; shared JS lowered 531 → 528 (Director, #1951)

**Context:** Six finished PRs sat in draft or `agent:blocked` on budgets (#1926, #1880, #1896, #1764, PR #1817, PR #1594).
`main` after #1682 measures shared JS 526.3 KB gz and themePark 23.0 / 23, jungle 28.9 / 29, sky 28.0 / 28, volcanic 28.0 / 28,
mine 26.3 / 28. Each PR's builder measured its own cost and found no dead code to cut; the costs are set pieces from the
level build issues (#1347 rule: ~2 KB per open build issue of a world), not drift.

**Decision:** `worldChunkGzipKB`: themePark 23 → 24 (#1922, Blimp hand-off, +0.4), jungle 29 → 32 (#1875 toucan clutches +1.9,
#1909 registry +0.25, #1765 world cues +0.7), sky 28 → 31 (#1897 island turf +1.5, #1765 +0.6), volcanic 28 → 29 (#1765 +0.5),
mine 28 → 29 (#1817 Ghost Shift +1.7 on main's 26.3). `scene.level8.objects` 90 → 95 (#1875: the clutches are two small meshes;
draws 61 of 114). `sharedJsGzipKB` **lowered** 531 → 528: main's 526.3 plus the Maelstrom roar's ~0.5 (#1594), as the #1948
decision promised once #1682 landed. `jsTotalGzipKB` 817 → 823, the sum.

**Consequences:** Total JS ceiling +6 KB for five player-facing features, paid for in part by taking back 3 KB of shared room.
Shared JS growth stays the thing to resist: per-world code goes to world chunks. A world that fills again gets a trim issue
before another raise.
