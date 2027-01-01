## 2027-01-01 — A boss's parts can wear out in the run's last seconds (Builder, #3358)

**Context:** A player at one hit a second left the Golden Blimp with 35% of his health. Fewer hit points would have cut a good player's fight short.
**Decision:** `WeakPointSpec.worn`: in the last seconds of the run a hit takes several hit points of that part. The clock alone decides, so it is the same for everyone; the seconds are set per part, after a player at three hits a second is done with it. A worn hit pays as one hit point, not for all it takes: paid in full, a beginner's win came to 1.41x `maxScore`, over the second star (1.4x).
**Consequences:** Other bosses switch it on in `bossSpecs.ts`. Each needs its own seconds, measured at one and three hits a second with `npm run review`. A late win scores a little under `bossMaxScore`.
