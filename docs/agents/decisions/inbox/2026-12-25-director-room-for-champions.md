## 2026-12-25 — Room for the next queue: shared JS 504 KB, half a KB more in every world (Director)

**Context:** This morning's room (shared JS 501) is spent: `main` @ 58560845 measures 500.9 KB gz, and every world is within
0.1 to 0.6 KB of its budget. Level 9's answer to a long chain (#2629) is built and waits because it puts `world-sky` about
0.2 KB over. The queue filed today adds to all ten worlds (a champion each, what a missed shot kicks up) and to shared code
(those two rules, two dares, a spotter's book, the title's calendar).
**Decision:** `sharedJsGzipKB` 501 -> 504, every `worldChunkGzipKB` +0.5, so `jsTotalGzipKB` 811 -> 819, their sum. Startup
stays 303 and the largest chunk 260. A ride downloads one world, so it costs a player at most 3.5 KB more.
**Consequences:** The room is for that queue: each PR reports its bytes, and polish still pays for its own. This is the second
raise in a day, so the next queue starts from what features can replace, not from another raise.
