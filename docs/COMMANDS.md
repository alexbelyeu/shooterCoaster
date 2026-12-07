# Commands, tests and the smoke

Moved out of CLAUDE.md on 4 Dec 2026 (CLAUDE.md is loaded into every agent session and
subagent; this reference is read on demand). `grep -n "<command>" docs/COMMANDS.md`, then
Read the lines you need.

## Commands

```bash
npm ci                    # install
npm run dev               # dev server (vite)
npm test                  # vitest unit tests for pure modules (~1s; `npm run test:watch` to iterate)
npm run lint              # ESLint + the repo's `sc/*` rules (scripts/eslint/) + `scripts/uiTells.mjs` (fails when the UI's banned tells, docs/art/PERSONALITY.md "Never", go above `scripts/uiTells.baseline.json`)
npm run build             # `npm run typecheck` (`tsc -b . scripts/new-world`: the game and the new-world templates, the one place that list is written) + production build -> dist/
npm run build:portal      # the web-portal build (itch.io / Newgrounds / CrazyGames): relative paths, no analytics, share card or results Share button (#254: its link would take the portal's players off it; `__PORTAL_BUILD__`) -> dist-portal/ + dist-portal.zip (checked by scripts/portal/rules.mjs, which also fails a `go/share` link left in it; needs the zip CLI)
npm run check:bundle      # bundle-size budgets (budgets.json): each world's chunk (`world-<biome>-*.js`, `worldChunkGzipKB`), the shared JS (every other chunk a player can download, `sharedJsGzipKB`; the split is pure `scripts/bundleBudgets.mjs`, #1509), total as a backstop (what a player can download: the `?e2e=1`-only `e2eHook-*.js` chunk (and any chunk only it imports, #1316) and the `?theme=`-only `theme-*.js` score options are listed but not counted, and fail if index.html loads them, #1114, #1229), largest chunk, and the startup JS (what index.html loads, `startupJsGzipKB`)
npm run smoke             # headless playtest, the full run (the nightly's depth): title + every step on every level + the phone run (needs a build); `-- --shard <name>` runs one CI shard, the PR depth (e2e/shards.mjs)
npm run smoke:portal      # smoke the portal build served under /nested/path/ (the title and level1's ride, shot and results, ~5 min; CI `portal` job, only on PRs touching the portal's inputs (`vite.config.ts`, `index.html`, `public/`, `scripts/portal/`, `package*.json`, `ci.yml`) and nightly on main, which then keeps the zip as the 30-day artifact `dist-portal`; needs build:portal)
npm run prod-check -- --url https://scoaster.com   # deploy health check (#352; run after every production deploy by prod-smoke.yml): every built file served with its headers, /go + 404 routes, title, level1 to a kill, a phone run, the service worker offline; needs a build (its file list), no --url serves dist/ the way vercel.json says; `--checks assets,routes,offline` is CI's `offline (service worker)` job, on PRs touching the worker's inputs (#1004)
npm run lighthouse        # Lighthouse on dist/ (vite preview), mobile + desktop: fails below SEO 100, Accessibility / Best Practices 95; Performance printed only (needs a build + SC_CHROME; e2e-results/lighthouse.json; docs/marketing/SEO.md)
npm run verify            # test + lint + build + bundle budget + lighthouse + the full smoke; agents don't run it before pushing (builder.md step 7: test + lint + build + check:bundle + a narrow smoke) (CI's gate on every PR is its PR depth: parallel jobs, `unit + build`, `lighthouse`, one `smoke (<shard>)` each and a `pacing (<level>)` per level the PR can change (#761), then the required `verify` gate; a first `changes` job plans the run with `scripts/ciPlan.cjs`: a docs-only PR (`isDocsOnly`) skips the smoke and Lighthouse, and `unit + build` unless it touched `scripts/`, and still gets a green `verify`; e2e/README.md)
bash scripts/quiet.sh <cmd>    # run any noisy command with its output in a log file: prints status (+ failures and tail on error)
npm run og                # re-render the share card public/social/og-1200x630.jpg (a level-1 frame under the title logo) and the title posters public/poster/*.webp (needs a build) + the icons from public/favicon.svg (favicon.ico, apple-touch-icon, manifest icons/; `-- --icons` for just those, no build; `-- --poster` for just the posters, `-- --card` for just the share card)
npm run clip              # render the level-1 gameplay clip (MP4 + stills) to docs/marketing/media/ in virtual time, the GIF to e2e-results/clip/ (needs a build + ffmpeg, ~15 min; `-- --level <id>` for another level; the vertical cut: `-- --size 720x1280 --ride-only --seconds 16.4`; the title alone: `-- --title --seconds 9` (`--attract` for attract mode); the level's intro tour before its ride: `-- --tour --from 0`; a quick review clip of one stretch, no menus: `-- --level level6 --from 0.13 --seconds 6 --direct --quality low`; re-render policy in docs/marketing/media/README.md)
npm run new-world -- <levelId> --name "<Name>" --biome <biome> [--interior] [--score-from <levelId>] [--dry-run]   # scaffold a new world (#460): biome files and registry entries from the templates in scripts/new-world/ (real TS, typechecked and linted; the plan is pure in scripts/newWorldPlan.mjs), its music score copied from `--score-from` (default level1), the level (a starter roster), every registration and gate (scene / pacing budgets as placeholders the first local smoke fills), then prints what is left by hand (docs/LEVEL-KIT.md); refuses an existing id
npm run review -- --level <id>   # ride review (#925): the level's whole run in virtual time, played as the pacing gate plays it (`PLAYER_HITS_PER_SECOND` hits a second on what the rider can shoot), with what is shootable every step → e2e-results/review/<id>/sheet.jpg (a labelled frame every 2 s, red when nothing is shootable) + review.json (timeline, gaps, the boss's framing, flicker); needs a build, ~3 min; every PR that changes a ride, its waves, a boss or a level's effects runs it (docs/RIDE-KIT.md "What the rider must see"); `--no-fire` shoots nothing
npm run turntable         # enemy turntable (#380): every enemy + boss up close under studio light -> e2e-results/turntable/ sheet.png, <id>-angles.png (front / side / back / 3/4), <id>-motion.png (4 frames over a cycle), results.json; builds dist-turntable/ (`-- --skip-build`, `--only crow,kraken`, `--biome ocean`); the page is turntable.html (`npm run dev` serves it: `?enemy=<id>`, `&animate=1`, `?yaw=`, `?biome=`), never in the game's build; CI's `turntable` workflow uploads it, with `rides.png` from `--rides` in `rides/`, on PRs touching src/entities/**, src/track/** or the dev pages, and goes red when either fails; `-- --rides` renders the ride elements strip instead (#698: `rides.png`, the demo circuit's loop, zero-g roll, corkscrew… from the seat and a shot hit upside down, then the special mechanics' circuit (#699): station launch, jump gap, drop track, backwards and a shot hit facing back; the page is rides.html, `src/dev/rides/`)
npm run audio:render -- --music <title|level1..5> | --sfx-sheet [--level id] | --mix <level> [--boss] [--theme <name>] | --ride <level> | --launch <level> | --resume <level> [--unpaused]   # offline render of the game's sound → docs/audio/renders/<name>.{mp3,json,png} (needs a build + ffmpeg, ~20 s); (--music also takes `results-win` / `results-lose`, the results screen's two cuts, and a theme option `<slot>.<name>`; `--seam` starts 10 s before the loop seam; `--layers 0..3|ramp` plays the score's intensity layers); a --mix also renders its music alone to measure each kill against (and its seams on); `--boss` adds the boss's arrival and defeat, the score's boss section and sting, 30 s; `--theme <name>` plays a theme option in its slot's place (`?theme=`); `--ride` is the ride's own sounds (GO's launch whoosh, a chain lift, the drop's wind and rail rumble to top speed); `--launch` is level select's launch blip with the level's bank and room landing under it, checked for a click at the swap; `--resume` is a paused run's resume Ready / GO with the pause gate opening at GO (`--unpaused`: the same without the pause, which it should match)
npm run audio:render -- --score <file.scrim|vendored:1..6> [--engine port|original]          # one score alone through the port or the original Scrimshaw page (parity renders); --chain game plays a score file through the game's music chain (`--sting`: its sting near the end, then the loop)
npm run audio:check -- <file.wav|mp3> [--kind music|mix|sfx] [--seam s] [--click s] [--music stem.wav] [--strict]  # loudness, true peak, clipping, bands, seams, clicks at a cut, gun tail, kill over music vs the sound bible's targets
npm run audio:variety     # score variety matrix (#1434): every level score, the title and the theme options fingerprinted (src/audio/scrim/variety.ts), the distance table and the closest pairs with what they share (`-- --top N`); the gate is src/audio/scores/variety.test.ts against its baseline
.venv-bpy/bin/python tools/art/crow.py   # rebuild the Blender crow spike's GLB (#1040, not adopted; setup in its docstring): only `npm run dev` and `SC_BLENDER_CROW=1` builds include it, with `?blenderCrow=1`
```

Unit tests live next to the code as `src/**/*.test.ts` (and `scripts/**/*.test.ts` / `e2e/**/*.test.ts` for agent tooling and the smoke) and run in plain Node
(`vitest.config.ts`): no DOM, no WebGL. Vitest caches transformed modules in `node_modules/.vitest-cache`; a module that calls `import.meta.glob` stays out of it (`scripts/vitestGlobCache.ts`, #1558), so a file added under a glob counts on the next run. A test may call `expect()` at most 50 000 times (`scripts/vitestAssertionBudget.ts`: assert once after a sampling loop, not inside it). Test pure logic (track curves, terrain
noise, scoring/stars in `src/levels/scoring.ts`, store actions, level configs);
keep pure helpers free of React/three imports so they stay testable. Adding a
level? `src/levels/LevelRegistry.test.ts` checks its `maxScore`, star thresholds
and `nextLevel` chain, and the curve/terrain tests sample its track automatically;
the smoke fails it until it has a `scene` entry in `budgets.json` (perf gate below).

Headless browser in Claude cloud sessions: the Playwright CDN is blocked, so run
`export SC_CHROME="$(scripts/ensure-browser.sh)"` once per session before `npm run smoke` (`--match-ci` for a Chromium whose
`pacing` / review figures match CI's exactly; the image's newer Chrome reads them differently, #1107).
The smoke test writes PNG screenshots + `results.json` (frames, draw calls, triangles,
avg frame ms, kills, score, combat stats, on-screen enemies, errors) to `e2e-results/`:
`title.png` (and `title-attract.png`, attract mode), then per level `<id>.png` (the ride), `<id>-enemy.png`, `<id>-combat.png`,
`<id>-shot.png`, `<id>-results.png`, plus step shots (`level1-boss.png`, `level2-wave.png`, …)
and `mobile-*.png` with `--mobile`. Each level prints one summary line; a level fails on
blank or stalled rendering, unreadable enemies, missing kills or effects, page errors, or
the **perf gate** (`budgets.json` `scene` ceilings; only the Director raises them).
The smoke has two depths (#372). On a PR, CI runs the rendering and integration checks as parallel shards
(`e2e/shards.mjs`: the UI steps, the ride and combat on every level, level1's frozen shot, results screen, quality
and speed, the phone run's touch play), each under a `smokeSeconds` budget in `budgets.json` (over it is a warning; on CI the shard
fails only past 1.5x it: `level3 shard took 11.0 min, budget 7.0, fails past 10.5`; a level shard's budget is scaled up, at most 2x, on a runner whose ride rendered
slower than a normal one's, `budgets.json` `smokeRideMsPerFrame`, `e2e/shardTime.mjs`). The deep checks (full boss fights, waves, the weather pulses, the Night Rides (levels 1–6, 8 and 9), FRENZY end, initials entry,
share, daily, Boss Rush, Grand Tour, pause, countdown, pickups, scrim, the phone menus, and `pacing`: every level's whole run played as a player (#925), failing a level whose
time with nothing it can shoot is over its `budgets.json` `pacing` ceilings, or whose run is too easy for that player (#1058: base score share, enemies bunched in one aim-assist circle, boss time to kill) against `budgets.json` `challenge`, `e2e-results/pacing.json`; game logic among them has unit tests next to its
pure module) run in the full smoke, nightly on production (`prod-smoke.yml`, as eight parallel parts, `--nightly-part <main|modes|rides|rides-late|deep|pacing|pacing-mid|pacing-late>` (`main`: UI, first-level and phone steps and level 1; `modes`: daily, Boss Rush, Grand Tour and levels 2–4; `rides`: levels 5–7, #1046; `rides-late`: levels 8 on; `pacing`: levels 1–4, `pacing-mid`: 5–7, `pacing-late`: 8 on, #1203, #1693), plus `slow`, level1 and level3's ride + results under cpu 4x (#539); a red one opens `agent:prod-broken`).
Every level's ride and `pacing` line ends with `programs after warm-up: +N` (shaders `ShaderWarmup` missed, with the moment
each appeared, #536; the nightly's `slow` and `pacing` parts, or `--gate-programs`, fail a level with one, PR shards only report it), and `--cpu-throttle 4` runs the ride under CDP CPU throttling, adding the longest
frame and the frames over 100 ms per level (`e2e-results/throttle.json`; the nightly's `slow` part fails a level whose longest frame is over its `budgets.json` `throttle` ceiling, #848); `--level-chunk-delay <ms>` serves the lazy level chunk that late (every step waits for `levelReady()`, #464). A red `smoke (<shard>)` check names the shard: reproduce it with
`node e2e/smoke.mjs --shard <name>`, a nightly failure with its step (`--steps` / `--levels` pick any subset); its screenshots are the run's
`e2e-results-<shard>` artifact. A new level needs a shard and a budget (`e2e/shards.test.ts` fails until then).
`drawCalls`/`triangles` vary with the camera: compare levels with the `scene` totals the
smoke prints. **The full list of what each step checks, its flags and the test hook
(`?e2e=1` → `window.__SC_TEST__`, the API the smoke and `npm run clip` drive) is in
`e2e/README.md`**: read it before changing `e2e/`, `src/testing/e2eHook.tsx` or anything a
smoke step checks, or when a failure needs more than its summary line.

