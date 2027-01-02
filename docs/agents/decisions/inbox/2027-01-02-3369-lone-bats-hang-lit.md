## 2027-01-02 — Level 10's lone bats may hang lit in the dark (Builder, #3369)

**Context:** To keep a good player busy, level 10 trades bats from its rings for 40 lone ones between them. With all of those in the dark (`EnemyWave.echo`) an average player earned 7 to 9% more on seed 1337 from extra "Echo!" bonuses; the issue allows 5%. A test held that every bat wave arriving in a dark section is an `echo` wave.
**Decision:** A wave of one bat may come without `echo` there: it is always seen and pays no "Echo!". Flocks still must be in the dark. 23 of the lone bats hang lit.
**Consequences:** Score within 4% of before. Putting them back in the dark raises every score on the level; give back bats or bonuses elsewhere if you do. The server's limits already count an "Echo!" on every bat (the Singing Geode), so they don't change.
