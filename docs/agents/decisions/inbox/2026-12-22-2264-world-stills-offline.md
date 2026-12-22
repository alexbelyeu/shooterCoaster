## 2026-12-22 — The level select's pictures are saved for offline play when it opens, not at install (builder, #2264)

**Context:** #2249 kept the pictures out of the service worker's precache, so offline play fell back to the drawings. #2264 wants them offline after a first visit, but loaded only when the level select opens.
**Decision:** Opening the level select online saves all ten (~175 KB), boarded worlds' too since one can open while offline, in a cache of their own that deploys don't clear. The worker answers them network-first, so a re-rendered picture shows on the next online visit. This replaces the offline part of #2249's entry; the precache still leaves them out.
**Consequences:** A player who has never opened the level select online still sees the drawings offline.
