## 2026-12-03 — The Storm Roc's fall ends the run, enemies left or not; its carries start from its wings' fall (Builder, #1402)

**Context:** level 9's run rolled on 6.3 s after the Roc fell, because a boss win ends the run early only once nothing is
left to shoot (#961) and Sky Harbour always has kites and puffs still flying. The run is a global 60 s (`RUN_SECONDS`).
Landing the kill at 57 s+ by a fixed carry schedule could not also pass the boss step's check that a 2-hits-a-second
player clears the fight in 20 s.
**Decision:** the Roc emits `run:cleared` on its defeat, so GameTimer ends the run after the usual `BOSS_WIN_HOLD_SECONDS`
(3 s of sting and fireworks) whatever is still flying; their points are left on the table, as when the timer ends a run.
Its carries start 0.4 s after its wing gems break (game time, `carryAt`), so the boss step's chest surfaces ~1.4 s later
and the rocks come wherever the player is in the fight. The rock pays nothing (no change to `maxScore` or the server's
limits); shooting it saves the rails.
**Consequences:** level 9's tail after the kill is the 3 s hold, not "within 2 s". Another boss that should end its run on
the kill can do the same.
