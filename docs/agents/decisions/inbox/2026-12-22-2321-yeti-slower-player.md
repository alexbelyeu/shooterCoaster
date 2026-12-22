## 2026-12-22 — The Yeti falls to a player at 2 hits a second (builder, #2321)

**Context:** At 2 hits a second the Yeti stood with a third of his health when the run ended. Up to six skuas flew nearer than his fists for 8 s, and the chain lapsed as he climbed out from behind his ridge, so a new frenzy's slow-mo took ~2 s of the fight.
**Decision:** One wave of four skuas in the fight, not three; fists 9 hp, not 10; his fists shut until he has risen (0.9 s), which holds the combo clock. A snowman a brute threw before his tell no longer breaks the chain as it lands. Level 4's `maxScore` drops 3520 to 3400.
**Consequences:** He falls at 57.2 s at 2 hits a second and in 12.1 s at 3, against a 12 s floor (`bossSecondsMin`): one hit point is 0.5 s to the slow player and 0.3 s to the default one, so there is no room to change his health alone either way.
