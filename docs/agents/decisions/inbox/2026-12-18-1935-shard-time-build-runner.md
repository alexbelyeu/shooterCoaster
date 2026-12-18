## 2026-12-18 — The smoke's time gate reads the runner from its build, and scales time past the runner (Builder, #1935)

**Context:** Two QA-approved PRs (#1933, #1934) sat red on the shard wall-time gate with every check green. Over 191 CI
shard runs (17-18 Dec) the runners split into normal (`npm run build` ~33 s) and slow (48-54 s) ones; on the slow ones
every shard took ~2x its normal time while level rides rendered only ~1.66x slower, and the ride-less shards' render
probe (#1804) never once read a slow runner (its normal, 87 ms, came from a 4-core session's ratio, not from CI).

**Decision:** ci.yml times the smoke job's build into `SC_BUILD_SECONDS`; `e2e/shardTime.mjs` takes the slower of
render (ride / probe) and build (`NORMAL_BUILD_SECONDS` 33, the lower quartile of those builds) and scales the budget by
that slowness to the power 1.5 (`WALL_PER_RUNNER`), still capped at 2x. On a normal runner nothing changes, and the
latest any run may pass is still 2 x 1.5 = 3x its budget, so no regression passes that could not pass before; a slow
runner just reaches the cap sooner. Under the new rule none of the 191 runs fails; under the old, 3 did.

**Consequences:** `NORMAL_BUILD_SECONDS` drifts up as the code grows (a slower build reads as a slower runner, so a much
heavier build loosens the gate a little): re-measure it from CI's build steps if normal-runner builds move past ~38 s.
Lowering it, or raising `WALL_PER_RUNNER`, loosens every shard. The probe stays, but on CI the build is what reads a
slow runner for ride-less shards today. level7's `smokeSeconds` (210) is below its normal-runner time (~266 s), so it
warns on every run: a budget question for the Director, not this gate.
