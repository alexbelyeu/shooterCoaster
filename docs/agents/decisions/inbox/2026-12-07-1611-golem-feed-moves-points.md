## 2026-12-07 — A fed golem pays exactly the imps it ate (builder, #1611)

**Context:** Level 5's imps feed the lava golems: each swallowed imp makes the golem bigger, one hit tougher and worth more, and the issue holds `maxScore` to the true maximum. A feed bonus above the imp's own worth would make feeding the best play and push the true maximum above `maxScore` by an amount that depends on where imps and golems happen to walk.
**Decision:** Each feed adds `SCORE_VALUES.fireImp` to the golem's kill and one extra hit (`GOLEM_FEED.worth`). Feeding moves points into one kill, never makes them, so `maxScore` (every imp and golem shot) stays exact; the choice is a fast, small hopping target now against one more shot on a big, slow one later (the combo multiplies the bigger single kill).
**Consequences:** Raising `GOLEM_FEED.worth` above the imp's score needs `computeMaxScore` and `scoreLimits` to count feeds first.
