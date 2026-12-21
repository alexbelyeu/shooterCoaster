## 2026-12-21 — A swarm's spot is scored by how square-on the rider sees it, not only how often (Builder, #2141)

**Context:** `bestSwarmSpot` picked the spot in frame in the most of a group's views. On level 6 that sent the first
lanternflies to the cave's roof (#1187), in frame all along the run-in but seen at a facing of ~0.1: they drew 8–15 px.
Weighting by nearness (tried in #2141's first run) sent every group to the cave and broke #768's spread.
**Decision:** each view that passes the facing floor (`SWARM_MIN_FACING`) and the frame counts its facing cosine
instead of 1. The cave's roof perch is dropped for the cave's back and north boulder walls, which the car runs at
(facing 0.6–0.9).
**Consequences:** every level's swarms now prefer face-on walls among those seen as long; the unit tests for every
level's swarm placement pass unchanged but level 6's, which now pin the cave walls. The lanternflies at 16 s are
face-on but still ~10–12 px drawn (the back wall is ~800 units off): reading 24 px there needs a bigger lanternfly
(see the PR's follow-up).
