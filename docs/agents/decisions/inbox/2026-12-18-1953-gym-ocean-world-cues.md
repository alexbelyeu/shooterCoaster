## 2026-12-18 — world-gym 50 → 51, world-ocean 26 → 27 for #1765's world cues (Director, #1953)

**Context:** #1952 sized its raise for PR #1765 (#1447, P1, each world's own cues) from the three worlds over when #1764 was
filed. Since then #1950 (#1682) moved the gym's junction sign and belay rules into world-gym (main 49.5 / 50), and world-ocean
sits at 26.0 / 26. Each world's nine cues cost ~0.6 KB in its own chunk; there is no shared boilerplate left to move, and
cutting ocean's 0.6 KB would mean dropping cues from its set.

**Decision:** `worldChunkGzipKB` gym 50 → 51, ocean 26 → 27; `jsTotalGzipKB` 823 → 825, the sum (`sharedJsGzipKB` stays 528).

**Consequences:** +2 KB total ceiling for a P1 audio feature that ships in every world. Gym and ocean are now full again
(50.1 / 51, 26.6 / 27): the next set piece in either gets a trim issue before another raise.
