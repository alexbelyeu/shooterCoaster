## 2026-12-07 — Builders keep one open PR per level (Alex, chat)

**Context:** Approved PRs kept conflicting with main and bouncing back to Fix (21 conflict hand-backs on the night of
6 Dec, one PR four times), mostly between PRs for the same level, which edit the same config, scene and test lines.
On 6 Dec level 8 had four open PRs and level 9 three.

**Decision:** The Builders dispatcher skips an issue for a level that already has an open `agent/*` PR, unless the
issue is P1 or `steering` (runbooks/builders.md step 2). The splits that stop mechanics sharing files (#1621, #1622,
#1726) remove the cause; this keeps levels from colliding meanwhile.

**Consequences:** Work spreads across levels; a level with an open PR waits for it to merge before its next issue.
