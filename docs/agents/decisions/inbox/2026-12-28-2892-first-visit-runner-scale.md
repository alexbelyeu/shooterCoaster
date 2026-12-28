## 2026-12-28 — The first-visit ceilings scale with a slow runner's build time, only past 50 s (builder, #2892; the Director's decision and figures)

**Context:** The `firstVisit` ceilings (#2295) are wall time, so a slow CI runner alone turned `main` red: desktop's ride started at 52.1 s against 52 s, on a runner that took 58 s to build. Across the last 40 completed CI runs (27 Dec), ride started / slowest first kill:

| Visit | Build | Visits | Ride started | Slowest kill | Ceilings |
|---|---|---|---|---|---|
| Desktop | 50 s or less | 16 | 30.2 to 34.6 s | 37.0 s | 52 / 60 s |
| Desktop | over 50 s | 17 | 34.3 to 52.1 s | 54.5 s | 52 / 60 s |
| Phone | 50 s or less | 23 | 33.4 to 41.7 s | 45.2 s | 62 / 70 s |
| Phone | over 50 s | 10 | 45.9 to 54.3 s | 59.4 s | 62 / 70 s |

**Decision:** Each ceiling is multiplied by build seconds / 50, clamped to 1x to 2x (`COVERED_BUILD_SECONDS`, `e2e/firstVisit.mjs`). The numbers in `budgets.json` stay. Refused: raising `desktop.rideMs` (looser on ordinary runners, where a slowdown of about 50% already goes unnoticed); scaling from the shard check's 33 s build (ordinary runners take 37 s or more, so nearly every run would be looser); scaling by the ride's ms per frame (not measured yet, and a slower level 1 would raise its own ceiling).
**Consequences:** At a 58 s build desktop's ride has 60.3 s, and every visit above is at least 13% under its limit. With no build timed (local runs, the nightly) the plain ceilings hold. If the build itself grows past 50 s on ordinary runners, the ceilings loosen on every run: raise the 50 then.
