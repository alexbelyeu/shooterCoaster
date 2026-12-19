Area: `e2e/`, `scripts/` (row to extend)

- `e2e/`, `scripts/`: the smoke's nightly `split` step (`e2e/smoke.mjs` `splitCheck`) rides level 1 in settled steps (`settledSteps.mjs`, `rideRate` 1) instead of polling on wall time at a sped-up clock, so it pops the same balloon animal at the same level time and freezes at the same game time every run (#1917). `__SC_STEP_SETTLED__`'s `settled()` may return a number, that step's size (the split step's coarse 1 s search before a balloon animal is on screen); `settledSteps.test.ts` pins it.
