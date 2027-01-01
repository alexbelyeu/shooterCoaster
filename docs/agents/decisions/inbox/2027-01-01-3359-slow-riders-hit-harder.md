## 2027-01-01 — A slow rider's last hits count for more on bosses 2, 4, 9 and 10 (Builder, #3359)

**Context:** At one hit a second the Giant Scorpion, the Yeti and the Mine Wyrm got away with one to three hits left, and the Kite Fortress's bar emptied as the run ended. Fewer hits on their parts would shorten the fight of a player at three a second as well.
**Decision:** Each boss's own numbers make a shot take more off it at a point only a slow fight reaches: the Scorpion's second sinkhole (`holeHarm`), a Yeti who boarded with a fist given up (`chestHarm`), 9.5 s into the Wyrm's Coil (`COIL_TIRES`), 13.5 s into the Fortress's fight (`ROC_TIRES`).
**Consequences:** A beginner beats each at about 57 s; a player at three hits a second never sees it. Lowering `bossSpecs.ts` hits instead would change both. Not a shared rule: #3358 decides whether one is worth having.
