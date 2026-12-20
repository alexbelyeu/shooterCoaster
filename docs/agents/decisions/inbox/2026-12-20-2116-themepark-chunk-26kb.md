## 2026-12-20 — world-themePark budget 24 -> 26 KB for level 1's Hall of Mirrors glass (Director, #2116)

**Context:** #2102 (P2, from the 20 Dec ride review: level 1's Hall of Mirrors reads as "a black box with flat white
slabs") adds ~1.5 KB gz to `world-themePark` in PR #2117 (main 23.9 KB of 24; branch 25,969 B): a fragment shader that
traces the hall repeated behind each panel (no render target), funhouse warps per panel pair, a striped canopy (+1 draw).
Trims already made: old glass geometry deleted, canopy from three's cylinder, GLSL tagged for minification. Shared JS
stays at main's 528.0. The builder found no behaviour-neutral ~1.4 KB cut elsewhere in the chunk.
**Decision:** raise `worldChunkGzipKB.themePark` to 26 KB and `jsTotalGzipKB` by 2 (their sum, `bundleBudgets.test.ts`;
834 stacked on #2113's city raise). Level 1 is every player's first ride and the funhouse sits 16 s in, inside the
first-30-seconds window the vision optimises for; the cost is in level 1's lazy chunk, not shared JS. 26 rather than 25
because the branch measures 25,969 B, over 25,600.
**Consequences:** ~0.6 KB themePark headroom after #2117. This is the themePark chunk's **last raise for M4**: later
themePark work funds itself. Because level 1 is the chunk new players download first, treat it as near-shared: prefer cuts.
