## 2026-12-26 — The mine, the jungle and the city get room for what is queued; the total stays (Director, #2648)

**Context:** The champions (#2648, branch `agent/2648-world-champions`) were trimmed to fit `world-mine`'s 32 KB, then the cavern's depth (#2756) landed first. With `main` at a52eb100 merged, the branch reads 32.2 KB. The jungle has 0.3 KB left and the city 0.4, and a champion (#2655), an encore (#2695) and shootable scenery (#2730) still want about 0.35, 0.25 and 0.3 KB a world. The champions have already cost three builder rounds.
**Decision:** `world-mine` 32 -> 33 KB, `world-jungle` 36 -> 36.5, `world-city` 28 -> 28.5. `sharedJsGzipKB` gives the 2 KB back, 500 -> 498 (492.9 on `main` since #2723), so `jsTotalGzipKB` stays 837.
**Consequences:** A player downloads at most 1 KB more for a world and no more in all. This room is for those three issues; anything else in these worlds pays for its bytes by trimming.
