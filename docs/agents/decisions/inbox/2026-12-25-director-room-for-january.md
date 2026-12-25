## 2026-12-25 — Room for January's features: shared JS 501 KB, half a KB more in every world (Director)

**Context:** `main` @ 8591bc11 measures 497.4 KB gz of shared JS against 498, and all ten worlds are within 0.3 KB of their
budget, seven of them within 0.1. December's passes took shared JS from 528 to 494, and the last ones found little more. The
next queue adds something to every world (an answer to a long chain, a rare visitor, a second hue in level 5, a lit finale in
levels 8 and 9) and three things in shared code (passing the gun, the daily's stamp card, the results' next goal).
**Decision:** `sharedJsGzipKB` 498 -> 501, every `worldChunkGzipKB` +0.5, so `jsTotalGzipKB` 803 -> 811, their sum. Startup
stays 303 and the largest chunk 260. A player downloads one world at a time, so a ride costs at most 3.5 KB more. This
replaces "the chunk's last raise for M4" for the worlds that had it.
**Consequences:** the room is for that queue: each PR reports its bytes, and polish still pays for its own. Another raise
needs a measured reason, as before.
