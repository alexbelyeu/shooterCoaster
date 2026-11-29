## 2026-11-29 — A normal ride per level shard; level6 and level7 shard budgets from their own runs (Director, by Alex, #1148)

**Context:** The shard-time judgement (`e2e/shardTime.mjs`, #394) scaled every level shard's `smokeSeconds` by its ride's
ms per frame over one normal runner's 300 ms, measured on 7-9 Nov. Level 6's hall renders at 800-1800 ms a frame on
every CI runner, so the scaling sat at the 2x cap on every level6 run, fast runner or slow, and its 3.0 min budget
(never measured on level 6) was over on every run: the slowest runners tipped past 9.0 min and read as a flake (#1147).
By 27-29 Nov no level's ride came near 300 any more (lower quartiles 450-900).
Alex chose option 1 of #1148 with the budget, in his comment of 2026-11-29T17:29Z on #1148: "option 1 with the budget".

**Decision:** `budgets.json` `smokeRideMsPerFrame` holds a normal CI runner's ride per level shard, the lower quartile of
its last 24 CI runs on main (27-29 Nov), rounded to 50: level1 450, level2 550, level3 650, level4 600, level5 650,
level6 900, level7 900, level8 500. `smokeSeconds.level6` 180 → 360 and `level7` 180 → 210: the median of each shard's
last ten CI runs on main (all after #1123), rounded up to 30 s (level6 345 s, level7 191 s). The other budgets stay.
Replayed over those 24 runs per shard, nothing fails and the worst run reaches 0.69 of its fail line (level6 had two
failures and every run over budget).

**Consequences:** The scaling measures the runner again on every level shard, and tightens the other levels' slow-runner
allowance (their worst run reaches 0.54 of its fail line). The normals change like budgets: only the Director, with an
entry here. A new world copies its previous level's normal (`npm run new-world`); `e2e/shards.test.ts` fails a ride
shard without one. Cutting level 6's render cost is #1149; when it lands, `smokeRideMsPerFrame.level6` and the budget
should come down from its new runs.
