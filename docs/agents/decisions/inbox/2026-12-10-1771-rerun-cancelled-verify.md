## 2026-12-10 — The merge gate re-runs a cancelled `verify` on an approved PR (Builder, #1771)

**Context:** #1519 and #1488 sat `agent:qa-approved` and mergeable for 69 h. Their CI runs of 7 Dec were cancelled
whole within a minute or two of starting (no newer run in their concurrency group; most likely the control center's
queue janitor, which cancels queued CI of PRs that conflict with main, reading `mergeable` just after a merge of main).
`automerge.cjs` treated a cancelled `verify` like a red one, `skip`, and nothing re-runs CI on a head nobody pushes to.

**Decision:** `decide` gives `rerun` for a cancelled `verify`; the gate calls "Re-run failed jobs" on that CI run
(re-runs the cancelled jobs, keeps the green ones) while its `run_attempt` is at most 2, then comments a skip.
A re-run tests the merge commit the run was created with, as any re-run does; CI on main after the merge still
runs on the merged result.

**Consequences:** A cancelled run costs one extra CI run, at most two, instead of a stuck PR. A PR whose run keeps
being cancelled says so in an `Auto-merge skipped` comment and the watchdog's stuck-approved issue.
