# Code map inbox

Feature PRs never edit `docs/CODEMAP.md`: they add their code-map changes here, as **their own
file**. On 4 Dec 2026 CODEMAP.md was in 43 of the 45 PRs that conflicted with main (any two PRs in one area collided), and every conflict cost a Fix
and a QA session. New files never conflict. The Maintainer folds this inbox into CODEMAP.md every
night and deletes the folded files.

**File name:** `<issue-or-pr-number>-<short-slug>.md`, e.g. `1381-flash-freeze.md`.

**Contents:** one line per fact, opening with the file (or folder) it is about, by its path from the repo's root, and
under 600 characters (the fold cuts a longer one, and `scripts/codemapLines.test.ts` fails a map line over it):

```
- `src/combat/flashFreeze.ts`: holds the freeze window and its pure timing (`flashFreeze.test.ts`).
- `src/levels/environments/biomes/antarctica/standing.ts`: the Floe's standing waves.
```

A file at the repo's root (`eslint.config.js`) has no area in the map: open the line with the test or script that
pins it instead. `scripts/codemapLines.test.ts` fails on a line the fold can't take.

Reading the code map: `node scripts/codemap.mjs <path or word>` (it reads this inbox too, which holds
up to a day of facts not folded yet). The Maintainer folds with `node scripts/codemap.mjs --fold`.
