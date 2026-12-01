## 2026-12-01 — Longest-frame ceilings on the nightly `slow` part (builder, Director-released, #848)

**Context:** The nightly `slow` part (#539) rides level1 and level3 under CDP CPU throttling 4x and records each ride's
longest frame and frames of 100 ms or more (`throttle.json`), but nothing failed on them. The Director released #848 on
30 Nov once seven nights of baseline existed (24-30 Nov scheduled runs: level1 longest frame 1796-3051 ms, level3
1738-3291 ms; frames of 100 ms or more 18-36 and 18-37).

**Decision:** New `budgets.json` section `throttle` (`rate`, plus `maxFrameMs` per level) at 1.5x the worst night,
rounded up to 100 ms: level1 4600 ms, level3 5000 ms. `throttleGateProblem` in `e2e/slowPass.mjs` fails a level over it,
a level with no ceiling, or a ride at another rate, only in the `slow` part (`gateLongFrames` in `e2e/shards.mjs`); PR
shards and `--cpu-throttle` runs elsewhere only report the numbers. Like every budget, only the Director raises these.

The frames of 100 ms or more get **no** ceiling, though #848 named them: the settled stepper (#471) holds each step for a
runner-dependent number of frames, and at 4x nearly all are over 100 ms, so the count follows how many frames were drawn,
not how slow they were. A local run with much faster frames (longest 686 and 354 ms) counted 55 and 62, over any ceiling
the CI nights support; such a ceiling would fail a faster runner and pass a slower one.

**Consequences:** A level added to the `slow` part needs its own ceiling, or the part fails it. A real long-frame-count gate
would need a measure independent of the stepper (e.g. the share of frames over a threshold at a fixed frame budget): file
it if the trend ever needs one.
