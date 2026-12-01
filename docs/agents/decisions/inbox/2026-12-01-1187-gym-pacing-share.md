## 2026-12-01 — Level 6 on the 10% nothing-to-shoot share (builder, #1187)

**Context:** The gym was the last finished world allowed 15% of its run with nothing to shoot. Main's pacing step read 12%,
with its bunching p90 already at its ceiling of 2 (6 seconds at 3, the most it can have) and its base score 76% (ceiling 80%).
The level's enemy count is also at the 4-a-second cap (`LevelRegistry.test.ts`), so every lanternfly added there meant one fewer
enemy somewhere else.
**Decision:** The cave gets a swarm perch on its roof and six lanternflies on it at 15 s. The swarm (48) arrives at 16 s, and a
second wave of nine arrives at 24 s, landing in three groups between the swarm's groups through the climb. The mats' two rat
waves go from 9 to 7. The V8 branch's rats go from 8 to 12: only the hard route meets them, so they add to `maxScore` without
adding to what the main run can shoot. That keeps the base score at 78% and the bunching p90 at 2. `pacing.level6.noTargetShare`
drops to 0.1. The pacing step reads 8% (`--match-ci`, seed 1337).
**Consequences:** All three challenge measures sit near their limits on level 6: bunching has no spare seconds, and the base
score has 2 points of room. A level 6 change that groups targets more tightly, or that adds easy kills, will fail
`challenge`. Adding a wave anywhere in the roster changes the seeded slots of every wave after it, because they share one rng
stream, so check any roster change against the whole run.
