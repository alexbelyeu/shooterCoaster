## 2026-12-04 — Fewer Actions runs: Studio status and the merge sweep fire less (Alex, chat)

**Context:** shooterCoaster's runs share the account's concurrent-job slots with Alex's other repos. On 4 Dec
the conflict storm (94 bounces, each a full CI run) took about 30,000 runner-minutes against 10,000–14,000 on
other days, and that evening 162 runs sat queued (113 of them the merge bot) while another repo's CI waited
hours for a slot.

**Decision:** Studio status no longer runs on issue comments, label changes or merge-bot completions; the
15-minute schedule, CI and production-smoke completions, and issues opening or closing keep it current (the
control center shows live status). The merge bot's scheduled sweep runs every 30 minutes, not 10: the control
center starts sweeps when an approved PR waits. The merge bot keeps no concurrency group (#1568); instead the
control center's queue janitor cancels queued merge-bot runs but the oldest, and queued CI for PRs that conflict
with main. Every job has a timeout.

**Consequences:** The status issue can lag a label change by up to 15 minutes. Fewer runs compete for the
account's job slots.
