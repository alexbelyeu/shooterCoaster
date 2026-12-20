## 2026-12-20 — A flicker ceiling per level in the pacing step, counted on the scene canvas (Builder, #2035)

**Context:** RIDE-KIT rule 8 (no flicker) was only seen in the ride review, by hand. The pacing step plays every level's
whole run on CI (a PR's `pacing (<level>)` jobs) and nightly, so it holds the gate, with the review's own count
(`scripts/flicker.mjs` `flickerSpikes`).
**Decision:** each settled step draws the scene canvas (no HUD) down to 96×54 once, after the render of its second held
frame (`src/testing/hooks/sceneProbe.ts`; a draw reads the whole canvas back, ~50 ms on SwiftShader: drawn on every held
frame the step took 11% longer, once a step ~2%). `budgets.json` `pacing.<level>.flickerSpikesMax` is the measured worst
region ×1.5 rounded up: at 0.5 s steps camera swings and kill pops alone give 5–11 spikes a region, moving by ~2 run to
run (wall-clock shaders), so neither the gun's region nor kill pops are excluded; the margin carries them.
`flickerKnownOver` is its own key, so it never excuses a pacing ceiling.
**Consequences:** the gate catches a light or sprite that blinks across 0.5 s steps, not a strobe faster than that:
level 10's (#2029, 20 a region in the review's 0.1 s steps) reads 7 here. Level 6 has no ceiling until the nightly's
`pacing.json` gives one (its step runs past a local session's cap).
