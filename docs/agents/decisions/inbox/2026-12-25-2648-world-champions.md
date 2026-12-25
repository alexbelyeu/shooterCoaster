## 2026-12-25 — Champions are props that ride ahead of the car (builder, #2648)

**Context:** Each world gets a mid-ride fight smaller than its boss.
**Decision:** A champion is a set piece's `prop` target, not an enemy or a boss: its hits keep the chain without adding links, and it pays one bonus (`CHAMPION`) in `maxScore`. It keeps ahead of the rider's smoothed look, so it can't be ridden past. Level 10's canary moved from 25.5 s to 29.4 s (and stays 4.4 s, not 5) to leave the matriarch her window.
**Consequences:** Champions count in no kill total, wave or medal. Points are the same in every world; difficulty is `hits` against `seconds`, held by `champion.test.ts`.
