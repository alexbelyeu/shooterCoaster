# Code map inbox

Feature PRs never edit `docs/CODEMAP.md`: they add their code-map changes here, as **their own
file**. On 4 Dec 2026 CODEMAP.md was in 43 of the 45 PRs that conflicted with main (its rows are
single lines of up to 23 KB, so any two PRs in one area collided), and every conflict cost a Fix
and a QA session. New files never conflict. The Maintainer folds this inbox into CODEMAP.md every
night and deletes the folded files.

**File name:** `<issue-or-pr-number>-<short-slug>.md`, e.g. `1381-flash-freeze.md`.

**Contents:** one line per fact, naming the CODEMAP area (its row's first cell) it belongs to:

```
- `src/combat/`: `flashFreeze.ts` holds the freeze window and its pure timing (`flashFreeze.test.ts`).
- `src/levels/environments/`: the Floe's standing waves live in `biomes/antarctica/standing.ts`.
```

Reading the code map: `grep -rn "<path>" docs/CODEMAP.md docs/agents/codemap-inbox/` (the inbox holds
up to a day of facts not folded yet).
