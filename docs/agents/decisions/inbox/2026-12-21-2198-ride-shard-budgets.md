## 2026-12-21 — Ride shard `smokeSeconds` re-baselined from their own runs (Director, #2198)

**Context:** Most level shards' `smokeSeconds` still came from the 7 Nov PR-depth runs. On main's last ten
CI runs (20-21 Dec, `Smoke shard <name>` step time) the medians were level1 289, level3 226, level5 188,
level7 389, level8 278, level9 309, level10 198 s against budgets of 240/180/180/210/180/180/180: every run
warned and the green ones passed only on the slow-runner scaling (level8 failed run 50811393815 at 282 s).

**Decision:** Apply #1148's rule (median of the shard's last ten CI runs on main, rounded up to 30 s) to the
shards over budget: level1 300, level3 240, level5 210, level7 390, level9 330, level10 210. level8 240: its
median less the ~40 s of falls shots PR #2197 moves to the nightly. level2 (140), level4 (167) and level6
(337) are within budget and stay. `smokeRideMsPerFrame` is unchanged.

**Consequences:** A shard warns again only when it grows past its current normal time. level8 warns until
#2197 merges. level7's 390 is the largest step (it was 266 s on a normal runner on 18 Dec); a builder seeing
it climb further should look at what level 7's shard does, not ask for another raise. `e2e/shardTime.test.ts`
now pins level7's old 210 for the #1934 cases instead of reading the live budget.
