## 2026-12-22 — A stranger's first visit has ceilings (Director's numbers, Builder, #2295)

**Context:** #2236 timed the first visit but only reported it, so a slower one went unnoticed.
**Decision:** `budgets.json` `firstVisit`, in ms from navigation: desktop title 1000, ride 52000, first kill 60000; phone 1000, 62000, 70000. A ceiling was to stay report-only if any of the last ten green `main` runs came within 15% of it; none did (slowest: desktop ride 42.7 s, kill 45.8 s; phone 50.3 s, 54.6 s; titles 0.2 s).
**Consequences:** a stage over its ceiling fails the `level1` or `level2` shard and the nightly's `main` part. PR runners have a longer tail than those ten runs: over about 70 visits each on 21-22 Dec, all under the ceilings, the slowest were desktop 49.2 s and 52.3 s, phone 55.3 s and 60.4 s. If a red comes from the runner and not the change, the Director moves that number or drops it to report-only.
