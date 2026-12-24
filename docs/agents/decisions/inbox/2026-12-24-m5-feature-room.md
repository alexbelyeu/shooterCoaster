## 2026-12-24 — Room for the first M5 features: shared JS 498 KB, themePark 26, arctic 25 (Director)

**Context:** shared JS measures 494.0 KB gz against 494 on `main` @ 4b0522eb, so any shared feature turns CI red, and a
few stray bytes turn `main` red. December's passes already took it from 528 to 494 and the total from 836 to 798; the
last one (#2480) found only what packing ride data gave. The next queue adds things players meet in shared code: links
that carry a challenge, gun finishes won with stars, two rare visitors, more house rules.
**Decision:** `sharedJsGzipKB` 494 -> 498, `worldChunkGzipKB.themePark` 25.5 -> 26 (level 1's vertical loop) and
`arctic` 24.5 -> 25 (level 4's zero-g roll and first lift), so `jsTotalGzipKB` 798 -> 803. Startup stays 303 and the
largest chunk 260. This replaces "the chunk's last raise for M4" for those two worlds only.
**Consequences:** the room is for those features, each of which reports its bytes in its PR; polish still pays for its own.
#2532's shells were fitted without a raise and stay that way. Another shared raise needs a measured reason, as before.
