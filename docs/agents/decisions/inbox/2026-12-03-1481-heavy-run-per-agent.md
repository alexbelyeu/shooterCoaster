## 2026-12-03 — Token-heavy runs with subagents are judged per agent (builder, #1481)

**Context:** The watchdog filed every Builders run over 5M weighted tokens. At `builder_parallelism: 4`
a run is a dispatcher (~0.3M) plus four builders, each inside its 2.5M budget (1.1–2.1M in all six runs #1481 listed),
so a healthy run is ~5.5–7M and the issue reopened on runs with nothing to fix.
**Decision:** A run split into agents (the ledger's `agents`) counts as heavy only when it is over 5M *and* one
agent in it is over 3M (`HEAVY_AGENT`, just above a builder's 2.5M stop line). A run without a split keeps the 5M rule.
**Consequences:** A builder that blows past its OVER BUDGET stop is still filed, whatever the parallelism. Raising
`builder_parallelism` raises a run's total without filing anything; the daily total is what `builder_runs_per_day` caps.
