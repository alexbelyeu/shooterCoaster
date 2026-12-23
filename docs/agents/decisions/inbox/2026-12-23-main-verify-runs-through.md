## 2026-12-23 — A merge no longer cancels `main`'s running `verify` (Maintainer)

**Context:** `ci.yml` cancelled the run in progress on every new one, on `main` too. A run takes 25 to 40 minutes, so with merges closer together than that none finishes: from 00:19 to 07:20 UTC on 23 Dec `main` had no green `verify`, two red ones, 14 cancelled ones, and no daily deploy, which waits for a green `main`.
**Decision:** `cancel-in-progress` is off on `main`. The run in progress finishes; GitHub keeps only the newest run waiting behind it, so the merges in between are still tested together. PR runs are cancelled by a new push as before.
**Consequences:** `main` gets a finished `verify` at least every run's length, and a red one names a smaller set of merges. It costs the runner minutes that used to be thrown away part way. A finished run can be on a commit that is no longer the head, so a check that asks for the head's `verify` may still wait until merges pause.
