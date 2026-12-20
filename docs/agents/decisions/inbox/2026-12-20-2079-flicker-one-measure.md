## 2026-12-20 — The ride review counts flicker as the pacing gate does (Builder, #2079)

**Context:** the review counted flicker on a page screenshot (HUD and its own red/green label included) every 0.1 s step;
the pacing gate on the scene canvas every 0.5 s. Level 8 read 27 in the review against a ceiling of 9 set on the gate,
so a builder couldn't tell from the review whether the gate would pass.
**Decision:** both go through `scripts/flicker.mjs` `sceneFlicker`: the review draws the scene canvas down with the same
hook (`probeScene` / `sceneLuma`, `FLICKER_PROBE`) and its 0.1 s probes are thinned to one per 0.5 s of level time before
counting. The gate stays at 0.5 s (counting at 0.1 s would mean 5× the steps on CI). The review keeps an ungated
`every 100 ms step` line, since the gate is blind to a strobe faster than 0.5 s (#2029). On the unified measure level 8
reads 9 (two runs), every level is at or under its ceiling, and level 6 gets `flickerSpikesMax` 14 (9 ×1.5, #2058).
**Consequences:** the review's verdict line is the gate's; a fast strobe shows only on the review's ungated line.
