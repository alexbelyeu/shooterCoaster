## 2026-12-18 — No shared JS raise for the Maelstrom roar; #1682 first (Director, #1948, #1564, PR #1594)

**Context:** PR #1594 (#1564, level 3's Maelstrom roar) measures shared JS 531.2 KB gz against `sharedJsGzipKB` 531,
after its builder cut the overage from 2.2 KB to 0.2 KB. The rest is ~0.5 KB of new voice code in the audio engine
chunk; cutting further would drop part of the roar. The Ocean world chunk is full (26,589 / 26,624 B), so the code
can't move there either. The 2026-12-17 decision (#1888) raised shared JS 530 → 531 and said the next ask over 531
gets no raise: #1682 (move one-level code out of the shared chunks) comes before more shared growth.

**Decision:** No raise. `sharedJsGzipKB` stays 531. #1682 becomes P1 and `agent:ready` (M4) so it is built next.
#1564 stays `agent:blocked` with `Waits on #1682`. Once #1682 merges, PR #1594 merges `main`, runs `ship-check` and goes
back to `agent:needs-qa` unchanged.

**Consequences:** The roar (P3, sound polish) ships a day or two later. Every shared raise since 5 Dec has been a
fallback; the budget only holds if it is won back before it is spent. When #1682 lands, the next Director run lowers
`sharedJsGzipKB` toward main's new measure plus the roar's ~0.5 KB.
