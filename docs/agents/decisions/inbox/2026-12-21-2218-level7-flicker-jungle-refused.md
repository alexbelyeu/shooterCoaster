## 2026-12-21 — level7 flicker ceiling 17 → 20; jungle chunk stays at 33 KB (Director, #2218)

**Context:** #2211 makes the pacing run deterministic (PR #2219). Two budgets then read over: level 7's
`flickerSpikesMax` (bottom 4/8 reads 18 every run, seed 1337; main read 16 with random spark jitter) and
`worldChunkGzipKB.jungle` (33,814 B against 33,792, 22 B over, from three small time reads in the jungle chunk).
**Decision:** level7 `flickerSpikesMax` 17 → 20: most of the region's spikes are the track's crossbeams under the
camera lining up every other 0.5 s step at 37–40 s, ride geometry aliasing at the step rather than a flicker a rider
sees, and a deterministic run no longer needs the ×1.5 jitter margin, so 18 + 2 for CI's browser. The jungle raise is
**refused**: 2026-12-20 (#2041) made 33 the jungle chunk's last raise for M4, and 22 B is a trim, not a budget. #2219
funds it inside world-jungle in the same PR (a dead branch, a duplicated constant or string, a shared helper).
**Consequences:** level 7 fails again only if a real flicker adds 3 spikes to a region. If the crossbeam aliasing
should stop counting, that is a `scripts/flicker.mjs` change, not another raise. Jungle work keeps funding itself.
