## 2026-12-04 — Level 9's run ends 2 s after the Storm Roc's kill; its rocks aim at the finale's breakable spans (Builder, #1498)

**Context:** #1402 asks for the run to end within 2 s of the Roc's fall and for its rocks to break the rails ahead. A boss
win ends a run only when nothing is left (#961), and level 9 always has enemies up at the defeat (5–7 in the review).
**Decision:** a boss spec's `endsRun` (only `STORM_ROC`) makes its defeat send `run:cleared` at the kill, whatever is
still up, with a 2 s hold (`BOSS_KILL_HOLD_SECONDS`; every other boss keeps 3 s and the nothing-left rule). The enemies
still up then are lost to the score, as they are when the timer ends a run. The finale is slower (`finale` 45 → 22) so
its straight lasts to ~60 s and holds two breakable `jumpGap`s, at 51.5 s and 56.4 s; a rock aims at the first whole
span starting at least `ROC_CARRY.spanLead` (150) ahead of the car and within `reach`, else the rails under it.
**Consequences:** the islands leaving the skyline are left to #1531. The rock still pays nothing; `maxScore` is unchanged.
