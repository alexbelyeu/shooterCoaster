## 2026-12-21 — Week 10: M4 is a release candidate waiting on Alex; M5 "Ready to show" opens (Director, #2203)

**Context:** Week 9 cleared the merge gate (#1829 stopped on 16 Dec) and landed ~200 PRs: every 7 Dec playtest note, both new bosses (the Kite Fortress, the Mine Wyrm), the Maelstrom, level 10's Echo without strobes, levels 8–10 on the pacing targets. The Director's playtest on `main` @ a874b288 passes the ride step on all ten levels. What M4 still lacks is Alex's: his replay verdict, theme picks for levels 8–10 (#1436), and the telemetry migrations for the phone criterion. Meanwhile real players (W50 metrics) finished 28 runs and 23 of them ended at 0★. And every budget sits at its ceiling: week 9 spent fifteen Director budget PRs on a few hundred bytes each.

**Decision:**
- M4 stays due 7 Jan, framed as a release candidate: Alex's sign-off is one `needs-alex` issue (#2203) listing what changed since 7 Dec. The studio keeps polishing and doesn't wait on it.
- M5 "Ready to show" (GitHub milestone 4, due 31 Jan) opens now. Its exit criteria are in VISION.md: the first public post, a new player who gets it in 30 seconds and earns a star, and phones measured from real telemetry. The phone criterion moves from M4 to M5 if the migrations haven't run by 7 Jan.
- Budgets: no raise this week. #2204 reclaims room (shared JS ≤ 520 KB gz, each world 1 KB under its budget) and lowers the ceilings to match. Until it lands, a polish PR pays for its bytes by trimming. A raise needs a player-visible reason the trim can't cover.
- Stars: 1★ is calibrated to a weak player (`--hits 1` in the ride review) and 2★ to the default player, pinned by a test (#2206).

**Consequences:** fewer budget PRs and churn, and room for M5's first-time-player work. The idea backlog in VISION.md is rewritten: its "Night Rides for levels 8 and 9" item had already shipped in #1298, so #2178 is closed.
