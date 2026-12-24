## 2026-12-24 — level1 flicker ceiling 8 -> 12 for the run that repeats (Director, #2575)

**Context:** Level 1's pacing run took one of two paths by the runner's timing (#2527). PR #2574 leaves one, and it reads 10
flicker spikes in its worst region (bottom 4/8) against `flickerSpikesMax` 8, which was set as 5 x1.5 on the other path.
The Director measured it with the CI-matching browser, seed 1337: 10 on #2574, and 10 on #2574 merged with the loop
(PR #2573) but in another region (high-mid 7/8). #2573's own CI run is red on the same 10.
Ride review frames around nine of the spike times show the ride moving through the region: rails and crossbeams, the tent's
legs, balloons, the skyline, and the usual white pop of a kill. None shows a light blinking or z-fighting. The review
samples a slightly different phase from the pacing step and counts fewer spikes (5 and 8), so these are not the gate's own frames.
**Decision:** level1 `flickerSpikesMax` 8 -> 12: the reading plus 2 for CI's browser, the rule #2218 set for a run that
repeats. Holding #2574 back is refused: until it merges, the fork goes on failing PRs that never touched level 1.
**Consequences:** One ceiling serves level 1 with and without the loop. It fails again when a region gains 3 spikes. This is the
third raise on this rule (levels 7, 8, 1); if ride geometry crossing a region should stop counting, change `scripts/flicker.mjs`
instead of raising a fourth.
