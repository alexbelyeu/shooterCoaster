## 2026-12-21 — world-jungle stays at 33 KB; #2130's Swallowed maw is parked for M5 (Director, #2160)

**Context:** #2160 measured draft PR #2159 (#2130, P2: level 8's Swallowed maw as a carved stone mouth) at 34,954 B gz
in `world-jungle`, 1,162 B over 33 KB. With the glow, moss, creepers and cracks cut, the bare maw (lips, fangs, funnel,
ribs) is still 714 B over. #2150 found no behaviour-neutral jungle cut of that size, and the one candidate (re-encoding the
ride data) is #2151's. This is the third jungle ask in M4, and #2150 said a third one would be refused without review.
This entry is that review.
**Decision:** park (option 4). The budget stays at 33 KB. Option 1 breaks the pledge from #2041/#2139/#2150, which already
cost #2124 its lit passage for 340 B. Raising the budget now for 1.2 KB would make that refusal arbitrary. Option 2 is a
dodge, not a saving: a lazy chunk named `world-jungle-*` still counts against jungle (`scripts/bundleBudgets.mjs`), and
any other name lands in shared JS, which already had its last raise for M4 (#2147). Option 3 needs ~720 B that doesn't
exist. #2130 leaves M4 and is first in line for jungle room when M5's budgets are set. PR #2159 stays as a draft so its
branch and the verified look (21 Dec review, 54 and 56 s) are kept for that run. One exception: if #2151's re-encoding frees
enough jungle room for the full maw on top of the lit passage, #2130 can come back in M4 without a raise.
**Consequences:** level 8's finale keeps the flat olive face until M5 (or until #2151 frees room). That costs less than a
pledge that gives way on the third ask. M5's jungle budget should allow for the full maw as built (~1.2 KB), not the bare one.
