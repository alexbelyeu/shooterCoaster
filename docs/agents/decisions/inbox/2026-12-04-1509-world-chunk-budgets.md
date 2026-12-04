## 2026-12-04 — A budget per world chunk and one for shared code; the total is their sum (Builder, Director's call in #1509)

**Context:** Steering #1347 adds about five set pieces per level, each ~1–3 KB gz, almost all of it in its own world's
chunk, which a player downloads only when riding that world. All of them queued on one number, `jsTotalGzipKB`: on 3 Dec
it stopped 20 finished PRs (#1471), and each one-off raise was used up within hours. #1510 raised the total to 725 as a
stopgap and pointed here.

**Decision:** `check:bundle` sorts every chunk a player can download into **world** (`world-<biome>-*.js`) and **shared**
(everything else, a new lazy screen included; the e2e hook and `?theme=` options still don't count), in pure
`scripts/bundleBudgets.mjs`. Each world has its own `worldChunkGzipKB` entry: main's measure on 4 Dec rounded up, plus
~2 KB for each open #1347 build issue of its level (`docs/levels/<id>.md` "Build issues"): themePark 16, desert 26,
ocean 25, arctic 24, volcanic 28, gym 50, city 24, jungle 27, sky 24, mine 25. `sharedJsGzipKB` is main (509.8) + ~4 =
514. `jsTotalGzipKB` stays as a backstop and is their sum, 783 (`bundleBudgets.test.ts` pins that, and that every biome
has a budget). This supersedes the 700 KB "ten worlds" ceiling (already retired by #1510) and #1510's 725. Startup (321, #1510)
and the largest chunk (260) are unchanged. `npm run new-world` gives a new world 10 KB and adds it to the total.

**Consequences:** A set piece that stays in its world passes on its world's room alone; one that adds to `LevelScene`,
`index` or the audio engine spends the shared room, which has ~4 KB and is where drift shows. A world past its budget
or shared code past 514 is still a Director raise with an entry; a world's room is spent by its own brief's issues, not
lent to another world. Raising a world's budget raises the total by the same amount.
