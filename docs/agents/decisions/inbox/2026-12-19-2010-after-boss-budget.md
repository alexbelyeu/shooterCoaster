## 2026-12-19 — New pacing budget: afterBossSecondsMax per level (Builder, #2010)

**Context:** RIDE-KIT rule 4 says the run ends on the fight, and the ride review measured the run after the boss falls
(`bossTail`), but nothing gated it: on 19 Dec level 1 ran 4.9 s past its boss's kill, level 2 4.5–5.0 s, level 6 4.4 s.
**Decision:** `budgets.json` `pacing.<level>.afterBossSecondsMax`: the smoke's `pacing` step fails a level whose run goes on
longer than that after the boss falls (`bossTailProblems` in `e2e/pacingMetric.mjs`, under the entry's `knownOver` like the
gap and share). Set at the higher of the nightly pacing step and the ride review on main, rounded up to the next 0.5 s
(a ratchet, not a raise); level 10's boss is never beaten by the model player in either, so it takes the loosest measured
value, 5 s. A boss left standing passes this gate: whether it can be beaten is the framing and challenge gates' job.
**Consequences:** ~2.5 s is the target. A level issue that shortens its ending lowers its own value in the same PR; raising one
is the Director's (hard rule 6).
