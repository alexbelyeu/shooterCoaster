## 2026-12-04 — Auto-merge's merge job has no concurrency group (Builder, #1568)

**Context:** The merge job ran under `concurrency: group: automerge`. GitHub keeps one pending job per
group and a newer one cancels it, and a job waiting for a runner counts as pending. On 4 Dec the runner
queue was ~80 min deep while a PR label, CI completion or sweep queued a merge job every few minutes, so
each was replaced before it reached a runner: no merge for 2 h (78 of 100 runs cancelled) and 13
approved PRs stranded (#1568–#1580).
**Decision:** No concurrency group on the merge job; every queued job runs. Overlapping runs are made
safe in `scripts/automerge.cjs` instead: the merge pins the head SHA, labels are idempotent, comments
are deduped, and a failed merge re-reads the PR and does nothing when it was merged or changed meanwhile
(another run's merge answers "not mergeable", which would otherwise hand a merged PR back to Fix).
**Consequences:** Don't put a concurrency group back on the merge job (`automerge.test.ts` fails it).
After a backed-up queue drains, many small merge jobs run at once; each is a few API calls. Two
overlapping hand-backs of the same conflicting PR can still post the conflict comment twice (harmless).
