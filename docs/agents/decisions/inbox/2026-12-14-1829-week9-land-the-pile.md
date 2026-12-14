## 2026-12-14 — Week 9 lands the finished PRs before new set pieces (Director, #1829)

**Context:** Since 11 Dec every pull-request CI run is cancelled from outside the repo (#1829), `main` is red on
`world-sky` (#1812), and nothing has merged since 12 Dec. Sixteen finished PRs wait, most QA-approved, including both
missing M4 bosses (the Kite Fortress #1795, the Mine Wyrm #1718). With one open PR per level (decision 2026-12-07),
nine of the ten levels are occupied by a waiting PR.

**Decision:** Week 9 files no new set pieces. The queue is what is already ready, plus what unblocks as the waiting
PRs merge. New issues touch no level that has an open PR, or wait on it (`agent:blocked`, `Waits on #N`). Once PR CI
works again, the first merges are #1827 (with #1822's budget) to turn `main` green, then the approved PRs.

**Consequences:** Builders may run idle until Alex stops the canceller. That is cheaper than stacking more branches
that will all need merging with `main` again. M4's due date (7 Jan) stays. If the gate is still stuck on 21 Dec, the
next Director moves it.
