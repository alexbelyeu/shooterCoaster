## 2026-12-03 — Level 3's sea creatures dive when the Kraken falls (builder, #1466)

**Context:** After the Kraken fell, level 3's run went on to the 60 s timer (11.3 s on the review, 29 alive at the
defeat). The leftovers were not dived creatures (a dived one escapes and leaves every count): they were creatures the
rider had not yet seen (`SEA_DIVE.near` / `seenCos`), out on the lagoon 1000–1500 units off the finale, which
`outOfReach` (#983) rightly keeps as reachable (in range and in view of the rest of the ride) but which the review
finds hidden or a speck from the seat. Tightening `outOfReach` for them (range capped at `near`) still left the
ones the finale meets late: seen at 53–56 s, each stays its 4 s before diving, so the clear came at ~59 s anyway.

**Decision:** The boss's defeat sends every sea creature still up into its dive at once (`useSeaDive`, pure
`seaDive.hot.ts` `fleeSeenAt`; one already diving keeps its dive). They escape unscored in `SEA_DIVE.diveS` and the
spawner's clear (`bossWin.ts`) fires as soon as they are under. `bossWin.ts`'s rule (nothing reachable is counted
gone) is unchanged; the level's creatures now leave the sea with the Kraken.

**Consequences:** Nothing is scorable after the Kraken on level 3: a player who has not killed the leftovers by the
defeat loses them, as a missed creature dives anyway. `maxScore` and stars are unchanged; the model player (the
review, pacing) shot nothing after the defeat before this either. Another level whose enemies slip away
(`slipAway.hot.ts`) keeps its own rule.

A shorter run has fewer calm seconds after the boss, so the same 4+ seconds weigh more in the bunching p90: CI's pacing
step read level 3 at 4, over its `bunchingP90Max` of 3. The fix spreads the flying fish's lines at 8 instead of 6, rather
than raising the budget, which brought it back to 3.
