## 2026-12-02 — Auto-merge takes Alex's Claude sessions' branches too (Alex's session)

**Context:** Auto-merge only merged `agent/*` branches (2026-10-19: Alex merges his own). PRs from Alex's own Claude
sessions get `claude/*` branch names from the Claude app, so each one QA approved waited for Alex to merge it by hand:
#1166, #1210 and #1303 sat for up to a day and a half (#1246, #1307, #1308), and the work waiting on #1303 stalled with
them. Alex, 29 Nov and 2 Dec: nothing may depend on him; the studio moves ahead.

**Decision:** `scripts/automerge.cjs` merges approved, green, non-draft same-repo PRs into `main` from `agent/*` and
`claude/*` branches (`mergeableBranch`). A branch with any other name is a person's own and still waits for them (the
watchdog's `merge-own` alert stays for those).

**Consequences:** Alex's sessions still need QA's `agent:qa-approved` and a green `verify`, like every agent's PR. Don't
widen this to other prefixes without Alex's word.
