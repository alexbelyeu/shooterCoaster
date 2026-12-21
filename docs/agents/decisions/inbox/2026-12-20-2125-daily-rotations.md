## 2026-12-20 — Daily Run rotates all ten worlds from 2027-01-01, through dated rotations (builder, #2125)

**Context:** The Daily rotated levels 1–3 by `dayNumber % 3` forever (#184). Alex (#1347) wants more variety. A plain `day % registryLength` would change the level of every past day (and of today, mid-day, on the deploy that ships a new world), breaking old daily boards and ghosts and refusing scores from clients still on the old build.

**Decision:** `DAILY_ROTATIONS` in `src/levels/daily.ts` (and the same table in `api/_lib/daily.ts`) lists `{ from, worlds }` entries: from each UTC day on, the daily cycles through the registry's first `worlds` levels in campaign order. The first entry, from 1970-01-01 with 3 worlds, is exactly the old rotation; the second starts all ten on 2027-01-01, safely after this PR's deploy. The level ids come from the registry (the api from the generated `LEVEL_LIMITS` keys), never a hand list. A campaign-locked world is playable as the Daily; a daily never unlocks a world or awards medals (unchanged).

**Consequences:** Shipping an eleventh world fails `daily.test.ts` until someone adds a rotation dated after its deploy (in both files); never edit an existing entry or reorder the registry's first levels, or past days change level.
