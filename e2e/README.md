# e2e: the headless smoke test and the test hook

Moved out of CLAUDE.md (it was half of that file, which every agent loads on every turn).
Read this before you change `e2e/`, the test hook (`src/testing/e2eHook.tsx`, `src/testing/hooks/`), or anything a smoke step
checks, and when a smoke failure needs more than its summary line.

## Where the smoke's code is

`smoke.mjs` holds the browser, the step list, the time budget and the summary lines. The checks are in:

| File | What it checks |
|---|---|
| `smokeConfig.mjs` | the arguments, the plan (`shards.mjs`) and the shared limits every module reads |
| `smokeBudgets.mjs` | draw calls, triangles and shader programs against `budgets.json` |
| `steps/level.mjs` | nothing itself: opens a page and a level and rides to a moment, for the others |
| `steps/play.mjs` | `playLevel`: combat, the first shot, ghosts, the gamepad, bystanders |
| `steps/photo.mjs` | the ride photo and the falls |
| `steps/results.mjs` | the results screen, leaderboards, share menu, frenzy ending |
| `steps/hud.mjs` | HUD layout, the first-person weapon, taps, audio bursts |
| `steps/book.mjs` | the spotter's book: its way in, a sight shot, saved and drawn |
| `steps/target.mjs` | nothing itself: finds an enemy to aim at with time frozen and flies bullets to it, counted in frames |
| `steps/pause.mjs` | the hidden tab, the pause menu, photo mode, the countdown |
| `steps/ride.mjs` | speed, tunnels, repairs, the roost, a slow or failed level chunk |
| `steps/rideEvents.mjs` | waves, weather, bloom, night, pickups, split enemies, track switches |
| `steps/pacing.mjs` | the pacing step |
| `steps/boss.mjs` | the boss step and its kill cam (per-level figures: `bossChecks.mjs`) |
| `steps/modes.mjs` | endings, house rules, shared-link dares and the passed gun, the daily, Boss Rush, the Grand Tour |
| `steps/menus.mjs` | level select, the prize wall, settings, controls, quality |
| `steps/loading.mjs` | the title and its poster, the landing path, a first visit, a first ride's shader programs (`programsCheck`) |
| `steps/audio.mjs` | the audio step and the music crossfades |
| `steps/phone.mjs` | the phone run |

Step modules never import `smoke.mjs`, and imports between them must not form a circle (`e2e/steps.test.ts`).

## Smoke test (`npm run smoke`, `node e2e/smoke.mjs`)

Headless browser in Claude cloud sessions: the Playwright CDN is blocked, so run
`export SC_CHROME="$(scripts/ensure-browser.sh)"` once per session before `npm run smoke`. The `pacing` step and the ride
review give the same figures on every runner of one Chromium build, but not across builds: the image's Chrome 158 read
level 2 at 8% with nothing to shoot where CI's Chromium 145 reads 14% (#1107). For figures to compare with CI's, or to set
a budget from, use `scripts/ensure-browser.sh --match-ci` (@sparticuz/chromium 147, which matched CI's level 2 and 4 lines exactly, ~2x slower).
This section is the full run (`npm run smoke`, and the nightly production smoke); a PR's CI shards run only part of it
("Two depths" below says which). The smoke test writes PNG screenshots + `results.json` (frames, draw calls,
triangles, avg frame ms, kills, score, combat stats, on-screen enemy counts/sizes, errors)
to `e2e-results/`: `title.png` and `title-2.png` 6 s later (the 3D scene behind the title UI must not look blank, polled on a cold start; the fly-by camera must have turned ≥ 8° or moved ≥ 30 units;
a title sparkle's centre pixel must blend to a colour in [0, 1] (`pointCentreColour('title-sparkles')`: a glow dividing by the distance to the point's centre went NaN there and Bloom spread it to a black frame, #344); the files of the ride PLAY starts must have been fetched before the first press, the audio engines not imported (#3018); the self-hosted Lobster and Big Shoulders faces must have loaded; the start hint must show; attract mode (#419, #493): with `titleAttractIdleMs` 0 the title must enter it, `title-attract.png` is shot once the camera has blended to its closer shot (the 3D scene not blank, the letterbox bars black), and a pointer move (not a key, so the next press is still the first) must bring the menu back; W (WORLDS) must fade to black and open level select; the score engine's chunks (`player-*.js`, `synth-*.js`) must not be fetched before that press, and the press must load them, unlock audio and start the title score; back on the title, Enter (PLAY, #329) must start level1's run on the fresh save without passing through level select (`titlePlayCheck`); the poster (#376): with JS off, index.html alone must show the poster's logo and load its still, and `poster.png` must not look blank behind the logo, and the title page itself is shot over and over from its first paint until the poster has gone (two shots after): no shot may look blank outside the title UI (any that does is kept as `poster-blank-<n>.png`), and while both are up the live title's logo, tagline, PLAY, Worlds and Settings plates and hint must sit within 1.5 px of the poster's (`POSTER_PAIRS`; the summary line prints each offset); in every frame from the first paint to the poster's end a logo and PLAY must show, the live PLAY pressable (`watchPosterTitle`, #3236), and on a phone's page a tap on PLAY with the poster still up must start the ride (`posterTapCheck`), as must one on the poster's own PLAY before the game's script has arrived (`earlyTapCheck`, #3357; a failure lists what the page saw: presses, clicks, page loads, the level chunk, failed requests); the title scene must fit budgets.json `scene.title`: its draw calls, the more of the two screenshots' readings, its objects and triangles; the summary line prints them, the load shots and the seconds each phase took (`s: frames …, shot …, attract …`, #608)). The title page loads with `?e2e=1&gpuSync=1`: each frame waits for the GPU to finish the last, since CI's headless shell otherwise runs frames seconds ahead of SwiftShader and every screenshot waits for that queue (8–20 s a shot, which put the ui shard over its time budget); the level pages don't need it (#612: level1's shard on the headless shell took the same 2.4 min, 22 ride frames and 1.9–3.3 s a shot with `gpuSync` on every page as without it, and as on full Chromium: a level's frame is slow enough on SwiftShader that no queue builds up behind it); a `landing` step loads the campaign landing path
`/go/smoke-check?e2e=1&internal=1` (links we post point at `/go/<campaign>`, attributed by the page view's path; `robots.txt` disallows `/go/`):
it must boot to the title with no failed request, no analytics request and no page error, keep its path (only `internal` stripped) and show the "Internal device, not tracked" marker (skipped with `--base`); and per level `<id>.png` (after a ride to `--seconds` 10 of *level time* and at least `--min-frames` 10 frames, then game time frozen for the
ride stats, the perf gate, the shot and the enemy probe; the ride stops at exactly `--seconds` of level time, timer, game clock and ride together on the frame that gets there (`stopAtLevelTime`, #487: a poll used to catch it anywhere from 10.2 to 10.7 s, and level2's enemy probe failed at 10.7); its draw calls and triangles are that stopped frame's, read once one more frame has run (the hook reads a frame's on the next one: read sooner, level 8 sampled 77 or 95 draws by the poll's timing, #1014); the ride gets there in settled steps of `--seconds` / `--min-frames` level seconds (below), combat caps level time per frame (`timerStepMax`, 0.25 s) and ride `--ride-rate` 0.14 s of track per second of level time (`rideRate`: CI's ride, where the budgets were set; the game rides at most
3/60 s a frame), so a slow runner samples the same moment of the level from the same track point as a fast one; through the combat checks the level timer is then held (`holdLevelTime`: the game clock runs on, the run can't time out and no wave or boss comes due) until the step ends the level itself, so however long the checks take they never run into the boss or the end of the run (#305);
it fails as a stalled render loop only if the frames haven't rendered by 4× `--seconds`; the ride gives up only after 4× `--seconds` with no progress (level time advancing, or frames once it is at the target; the level's load gets `LEVEL_READY_MS` on top, `e2e/rideDeadline.mjs`), not 4× `--seconds` from its start, which cut a 2.2 s-a-frame runner's ride at 9.3 s and probed the wrong moment (#1032), and a ride stopped short of `--seconds` fails as `ride stuck at …`, and the summary line prints `frames=N in Xs levelTime=…`; the title waits the same way),
`<id>-enemy.png` (4× close-up of the largest on-screen enemy, time frozen), on level6 `level6-bystander.png` (#518: first in
its combat, two kills (their real shot left to land or fly out first) and a primed 5-chain, then `shootBystander()` on a live climber: the score must drop by the penalty it returns
(floored at 0; any level whose `stats().levelBystanders` is above 0 gets this check), the combo reset, no kill or hit counted, `bystandersHit` 1 and the penalty's popup saying the don't-shoot rule; the shot holds the red
"−18 Don't shoot climbers!" popup and the chalk puff; `level6 bystander: score a → b, combo 5 → 0` in the log; then, time frozen, at 960x540, 390x844 and 844x390 the hint must clear a wave card, GO!, the crosshair, the meter and a trick call, and there and at 320x568 every boss's "is down!" must stay on one line, clear of its bar and the panels, and a wave line, then a card, raised 0.5 s into another must be alone and centred from its first commit (#3098): `hudSigns.mjs`, #2627), on level8 with the nightly's `falls` step `level8-falls-open.png` and `level8-falls.png` (#1416: after the on-ride photo, the car held
behind the curtain's chord, time frozen: with the sluice gate open the sheet must run; then `shutFalls()` with the car in the gate's window, the level timer
run to `sluice().dryAt` and stopped there exactly (`stopAtLevelTime`, the same moment on any runner, #1700),
and from the same point the shrine's masks must be live with at least 4 on screen; any level whose `sluice()` is not null gets it), on level7
`level7-repair.png` and `level7-repair-closeup.png` (#1613: from the ride's frozen moment the level runs on in settled steps, so on the same frames on any runner (#2602), to the next street whose repair drone is free, `downRepairableBot()`
shoots its bot; a drone must take the job and mend over the wreck, on screen, frozen the frame the mending is first seen (`rideRate` 1 from that street's wave on, #1826), then the bot must stand again within 5 s of game time (#2875), `repairs().rebuilt`;
any level with a repair crew out, `repairs().crew`, gets it), on level10 `level10-roost.png` and `level10-roost-woken.png` (#1994: the level runs on
until a roost hangs, the car is put 100 arc units short of its first cap (`roostView()`), time frozen: every bat must hang asleep, drawn folded (its mesh
mirrored, which the wing shader folds on) and upside down, 2+ on screen; then `nearMissRoost()` fires a real shot past a sleeper, aimed at no bat, and with
the car held (`rideRate` 0) every bat still alive must wake, unfold and swarm, `roosts()`; any level with a `roost` wave gets it), `<id>-combat.png`
(after 4 s of autofire + `killNearest(5)`, with the weapon's muzzle flash + tracer and the
gold hitmarker held on the kill frame via `holdFeedback`; on the first level a primed 14-kill chain makes
that kill enter the 5× combo tier, and the shot must show the "×5 FRENZY" flash with its slow-mo held and, on the Theme Park,
the streak-15 pair of fireworks, its last burst held on screen (the coaster is held, `rideRate` 0, from the kills to the shot: each is aimed where the camera looks at launch, #2546); the kill's death effect must be live in the shot in its enemy type's style, held mid-spread, `death=<type>` in the summary; the first level then starts over, primes 5× and ends through the level timer mid-FRENZY: its results must be at `timeScale` 1 with the music not ducked, `frenzyEnd` in `results.json`; a reveal that never finishes saves `<id>-frenzy-end.png` and names every mounted results screen and its state in the failure, as the daily and phone results checks do), `<id>-shot.png` (one real shot two 40 ms
steps into its flight, time frozen), `level1-gamepad.png` (#819: a stubbed `navigator.getGamepads` pad's right stick steers the crosshair inside the hit radius of the nearest enemy the rider can shoot (`shootablePoints`; #1847: the nearest one on screen could be a far balloon whose hit radius was under the aim's error), time frozen, and RT is held with bullets stepping a fixed 0.05 s a frame, so a slow runner's stalled frames can't expire the stream before it arrives (#1812), then 0.5 s a frame for the 10 frames of a bullet's 5 s life once RT is let go, so the wait for the hit is counted in frames, not seconds (#2429) (with none in view, the level timer runs until one comes, #1028); it fails if the aim ends outside that hit radius, RT fires nothing or no shot hits, `gamepad` in `results.json`, `pad=` in the summary), `level1-ghost.png` (#844: a ghost stored for level1 aiming at (0.62, 0.45) of the view, loaded by a pause and back, time frozen; it fails if the ghost ring isn't drawn there or isn't translucent, `ghost` in `results.json`; the results step then fails when the run's best stored no ghost), `<id>-results.png`, `<id>-share.png` (the results share menu open) and `<id>-card.png` / `<id>-card-story.png` (the score card share image, #272). A level fails if
no enemy is on screen at that probe, or fewer than min(2, on screen) are ≥ 12 px (`enemiesOnScreen` / `readable` / `largestPx` in the summary), its biome particle field isn't mounted (`particles=` in the summary), it gets no kills, the page has left its run before combat or a real mouse click doesn't fire (both print the phase, level, element at the centre and the hook's `runLog`: each phase or level change with the stack that made it, #933), autofire is never due a shot, or never fires on the frames it was due with an enemy on
screen (`combat.autofire` in `results.json`, `autofireCheck.mjs`: with no enemy on any such frame it isn't judged, #3107), the `killNearest` hits never produce an `enemy:killed` (skipped if the
level timer already ran out), the level's boss arrives during these checks (they are the boss step's), the camera translates off the track pose at all
(kill feedback is rotation-only trauma, ≤ 1°, back to 0), the first-person weapon is off
screen / covers the centre / overlaps the HUD (on the kill frame, then at four extreme aims with game time frozen under the widest combo meter, 5× with a two-digit chain, #1079, at 1280x720 and again at 4:3 1024x768, #1083) / points > 25° off the tracer of the frozen fixed-point shot or of a second shot on the far side of the screen without `holdFeedback` (`aimJump=`; the gun snaps to every shot) (also
checked in mobile portrait + landscape, and in portrait at four extreme aims with the combo meter showing),
the camera aspect doesn't match the canvas (±0.01), any drawn bullet's screen radius exceeds 2% of the
canvas height (also checked on the phone run), a fresh shot isn't drawn at the muzzle tip, or the results screen never finishes its
reveal (`data-sequence="done"`, waited on for 30 s and 20 frames, whichever is later, so a slow runner gets the frames it takes (`revealWait.mjs`, #1203)), lacks the on-ride photo (#701: before the end the ride is put just short of its `photo` marker, then ridden past it at most 0.2 s of ride a frame and waited on in frames, not the clock (#1725), and must flash and write its moment visiting at most 1000 objects (a count, not ms: #2610); behind the results its JPEG must arrive, at most 1280 px, `ridePhoto` in `results.json`), shows a kill-cam card (#1309: this run never met its boss), shows no medal or not exactly the medals the run won, unsaved (#879: the run's last kill lands on a chain primed to the longest medal chain; #1304: then `hitGoldenTarget()` hits the world's hidden golden target, which must be out (`sight().goldenTarget`) and win its Hidden Gold, unless a stray bullet of the shot steps already won it), doesn't show the run's moment in view (#2250: on a fresh save the first star with its pennant, or the first three with the plush; none without a star; `results.moment` in `results.json`), lacks a stat line (its `data-stat` hits, accuracy, combo, time; hits must start with the kills) or the
Levels / Replay / Share buttons (inside the viewport, none overlapping, 44 px), offers Next Level while the next level is locked (or hides it while open), shows NaN, or disagrees with `stats()` on score or kills, has no local leaderboard fully inside 1280×720, or (first level) Enter with the mute button focused doesn't play on, or (level 1, #2362) the row open for initials lets its letters, stars and a five-figure score touch at 1280×720, 1920×1080, 844×390, 390×844 or 360×740;
on the first level the leaderboard is seeded so the run places 4th: the row must open for initials at the last ones used (AAA),
all with the Share button focused (#357): ArrowUp must cycle a letter, typing r e s must give RES without leaving or toggling mute (R and S are letters there), and Enter must confirm (not open the share menu), store
and persist it, with the board's line reading "This device's top 10" during the entry. That run has the online board (#365) on a stubbed API (`page.route` on `/api/leaderboard`, never the real one; `onlineBoard(endpoint)`):
after Enter it must POST once (level, RES, the shown score, kills, accuracy 0..1, seed, version), fetch nothing, and turn the board to the World board ("The world's top 10") with RES 2nd of 10 (`level1-results-world.png`), and then (each click a mouse click at the button's middle once the page's hit test puts it there, not Playwright's stable wait, which counts animation frames, #1937) Copy link must copy `shareText(1)`'s rank line ("I'm #2 in the world on …", #445) and Save image download the card with its `WORLD #2` ribbon (`level1-card-world.png`);
its frenzy-end rerun is seeded a full board out of reach and must show the board with no rank and no initials entry: the World board (fetched for that level), with nothing submitted;
`shareText()` must match the share format with the shown score, stars, level name and the `/go/share` link (`share_copy` campaign); a real Share click must open the share menu (#271) with Save image focused and every target in order (Save image, Copy image, Copy link, X, Reddit, Bluesky, Threads, WhatsApp, Facebook, LinkedIn, Email; items 44 px), inside the viewport and covering no other results button, each link carrying its own `utm_campaign=share_<target>`; Copy image must show "Copied!" and put the 1200×630 PNG on the clipboard, Copy link must show "Copied!" and put `shareText()` on the clipboard (both copies read from `.share-anchor`'s `data-answer` and the plate's label in that commit, #2055), ArrowDown must move focus to Copy image, Esc must close the menu with focus back on Share (network links are never clicked), and Save image must download `shootercoaster-<id>-<score>.png` and close the menu. `scoreCard('feed' | 'story')` must draw a 1200×630 and a 1080×1920 PNG (not blank: ≥ 20 KB) named after the level and score. Every page of a local run fails on a request to another origin
(not with `--url`). `--dist <dir> --base <path>` previews another build folder under a sub-path (`smoke:portal`: the title and level 1's ride, shot and results, what a sub-path and the no-other-origin rule can break; the rest of the game is the same code the site's shards and nightly cover, #486).
**A first ride's programs** (`programs`, #2558): a new context waits for the title to build the shared programs (`sharedPrograms` in
`initTimings()`, `src/canvas/sharedPrograms.ts`), presses PLAY and counts `linkProgram` calls until level 1's warm-up is done: at most
`MAX_FIRST_RIDE_PROGRAMS` (`e2e/firstVisit.mjs`).

**The first visit** (`firstVisit` on desktop, `mobileFirstVisit` on the phone profile, #2236) times what a stranger waits through: a
new context (empty storage) opens the site with `countdown=1`, presses PLAY as soon as it takes clicks, sits through the loading
screen, the intro and Ready / Set / GO, and rides level 1 until the model player (3 hits a second on what is in sight, as in `pacing`)
has its first kill. `firstVisit.times` in `results.json` holds ms from navigation to `titleMs` (`playReady`), `rideMs` (`firstPlayingFrame`) and `killMs`, `killLevelTime`
the kill's level time, which a slow runner doesn't stretch, and `startup` every startup mark between; the report prints
`desktop, from the link: title usable …, ride started … (loading …, intro tour …, countdown …), first kill …`; the three `parts` (#2295) run from PLAY and split at the `runLog`'s phase changes. Shots: `first-kill.png`, `mobile-first-kill.png` (HUD complete, inside the viewport).
Then the ride ends on 502 points with a medal won: the save's first results (#2969, `firstFinishProblems`) must show one star, one line of advice, two stats, Next Level and Replay, and no medal, prize card or board, nothing overlapping at 1280x720, 390x844 and 844x390 (`first-results-<size>.png`, `mobile-first-results-<size>.png`), and keep the medal. The `results` and phone checks save another ride first (`pastFirstFinish`) to see the full board. A stage
never reached fails by name. Ceilings are `budgets.json` `firstVisit` (`{ "desktop": { "titleMs", "rideMs", "killMs" }, "phone": … }`, any subset; only
the Director raises them), for CI's software-drawn runners: a stage over its own fails, one with none is only reported (`e2e/firstVisit.mjs`).
A runner that took over `COVERED_BUILD_SECONDS` (50 s) to build (`SC_BUILD_SECONDS`, set by ci.yml only) scales them by build / 50 s, up to 2x (#2892).

`npm run smoke` also passes `--mobile`:
first, on a page of its own closed before the run's opens (two drawing pages share one software GPU process and starve each other), holds Settings, opened from the title, to Back on screen in a phone's browser (`phoneBackProblems` at `SAFARI_SIZES`, #3327) and full screen at 390x844 and 412x915 (#3337), with "More below" at its foot at 390x664 (the nightly's `mobileMenus` does the same from the pause card and holds the results' plates there), then the level select to rides first at 390x664, 390x844 and 844x390 with no ride starred (upright, the second ride's name too) and at 360x640 with all of them (`phoneWallProblems`, #3016: the next ride's picture, name and stars on the first screen, no locked gun or bare hook there, everything else 44 px and in reach; `mobile-wall-<size>.png`), and an upright wall with every ride starred to at most 15% longer than a new save's at 390 and 360 px wide, every medal ticket folded in a phone's browser (#3327) and each a tap on a ride's Medals plate or an arrow key away (`medalPlateProblems`, #3145), the Boss Rush and the Grand Tour each with its own picture (`modePictureProblems`), and there and sideways at 750x342 and 844x390 every Rule and day / night switch 44 px to a finger and clear of the next, sideways with at least 85% of each ride's picture clear and the first row whole (`switchProblems`, #3363); then
an iPhone 13-like touch context (390x844) taps WORLDS (at its centre, `tapCentre`: its pulse never settles, so no Playwright stability wait) and taps a level (the title music must ramp out from full and be disposed, the level music ramp in), then in portrait and
again in 844x390 landscape taps the canvas up to 10x, each tap 15–30 px off the nearest
enemy the rider can shoot (the car parked while the level timer is held, `holdLevel`, so a slow runner's car is still at the wave, #3122; held from before the level's card is tapped and let go only until an enemy shows, `playToFirstEnemy`, so a slow runner's run can't end under the checks, #3132; game time frozen while tapping, and it fails if the freeze did not hold: `timeScale` must still be 0 after the taps), and requires kills and at most 3 misses (touch aim assist; #2685: a tap's bullet can hit only the enemy it was aimed at and flies 0.5 s a frame for up to 10 frames, so a slow runner can't expire it; the failure names the frames drawn and each target); checks
camera aspect == canvas aspect in portrait, landscape and after rotating back, that the
HUD is inside the viewport with no overlap in both orientations, that a chain of 138 with "in the bag" or "combo lost" clears pause and the sound button at 390 and 360 px wide (#2362), that held sideways (844x390, 667x375, 568x320) the meter starts at least 80 px under the middle of the screen and covers nothing beside it (#3051), the pickup badge there covers neither the radar, pause nor the gun (#3059), and neither the same lost chain's swing (#2761) nor "The full 100!" runs into the gun, that the first Showstopper's how-to line is the only call up (#3267) and clears the boss bar, pickup badge, bystander hint and crosshair, both where it hangs before a boss and with his bar up (#3296), and its rocket the meter (`showstopperHud.mjs`, #2410; upright at 390x844 and 360x740, sideways at 844x390, 667x375, 640x360 and 568x320; level 1's ride checks it at 960x540 and 1280x720), that the four milestone calls are whole and clear of the bottom row at 390x844 and 360x640, that points up before a call or landing on it stay clear of it and under it (#2941), and a trick call clears the how-to line, a crosshair's width round the crosshair and a wave card hung over it (the crosshair held mid-screen, #3130, and every point before it gone, #3135; `hudCallProblems`, `callMilestone(n)`, `callTrick(x, y)`, #2513; level 1's ride at 960x540 and 1440x900), that the SFX node count doesn't grow across the taps and the music ducks while time is frozen (and opens again within two frames of the game's `timeScale` back at 1: once `setTimeScale(1)` lets a FRENZY or last-kill slow-mo the taps set off run out, at most 8 s), runs the `audioBurst` SFX stress in portrait and after rotating (every desktop level runs it too: any page error or dropped sound fails, and so do fewer than 10 of its 10 spaced kills reaching the engine, `killsPlayed`, summary `audioBurst=ok kills10/10`), rides past the on-ride photo's marker as the desktop levels do (#973), and taps Pause (`mobile-level-select.png`, `mobile-level1.png`,
`mobile-level1-landscape.png`; `--skip-desktop` runs only that). Then, on the results, its photo must develop and the print load, inside the viewport in 844x390 landscape and not cut off sideways in portrait, where it sits under the leaderboard (`mobile-results-photo-landscape.png`, `mobile.ridePhoto` in `results.json`). **Look at the screenshots** with the Read tool — that is how you
playtest visually. Waits are polled against the frame counter because software
rendering can run at ~1 fps; tune with `--seconds`, `--combat-seconds`,
`--min-frames`, `--levels level1,level3`, `--shot-timeout <ms>` (default 120 s),
`--seed <n>` (default 1337). Every smoke run pins that run seed, so enemy spawns are the
same each time; a `seed-check` step reloads the first level and requires the same
`spawnDigest()` for the same seed and a different one for another seed. A `hidden-pause`
step fakes a tab hide (`visibilitychange`) on the first level: the run must pause, drop a
held trigger, keep `timeRemaining` still over 5 s hidden, stay paused when shown again, and
after Resume neither reset nor jump the timer, a combo primed before hiding must survive the pause, and the kills made
before it must stay (no killed enemy back), and the Showstopper's how-to line, told before hiding, must not hang again (#3282); the world is frozen while paused (track fraction `rideProgress`, live enemies and
`nextWave()` unchanged over the 5 s and through Resume's Ready / GO countdown, the pause mix on; the frozen world is read after
`settle()`, the canvas's next commit: an enemy whose fly-in ended (or wave arrived) on the last frame before the hide registers as a target
a commit later, which on a slow runner landed after the first read, #1938; `--cpu-throttle <rate>` throttles this step too), then the ride goes on from
the same spot and the next wave arrives at its original level time (slack: 1 s for the whole-second timer store plus two of the longest
frames since Resume, `maxFrameMs`); a window `blur` must pause too.
A `pause-menu` step on the same page opens the menu through the hook (`pause.png`): the card inside 1280×720 with the level
name, Resume focused, ArrowDown moves focus, then photo mode (#828): Photo hides the card and every HUD element, a mouse drag and the wheel must turn and zoom the orbit (`photo` in the hook: yaw, radius, height over the terrain), `level1-photo.png` is the orbited frame, Save must download a non-blank `scoaster-<level>-<YYYYMMDD-HHMMSS>.png` (kept as `level1-photo-save.png`) and Back must bring the card back with the ride camera on the same pose (`cameraPose()`, within 1e-4); then Esc resumes; pause is rebound to P in the card's Settings (#998: Esc then must not pause, P must pause and resume) and Reset there gives Esc back; and Restart starts the level over (kills, score, timer, ride; paused again, the card's `[data-stat="hits"]` reads `0 of …`). The
phone run checks the card after its Pause tap in landscape and portrait (`mobile-pause-landscape.png`, `mobile-pause.png`: inside
the viewport, no sideways scroll, 44 px buttons, no title, button, score, stars or hits line past the card's gilt lining; #2582, #2588: also at 390x844, 360x640, 320x568, 568x320, 667x375, 844x390 and, in Safari (#3326), 390x664 and 750x342, with a five-digit score and every level name, each with the stars and with the longest Pass the Gun turn line, #3252; `mobile-pause-widest.png`, `mobile-pause-landscape-widest.png`, `mobile-pause-browser.png`, `mobile-pause-browser-side.png`), then taps its Settings (`mobile-settings.png`: fits 390 px, 44 px targets)
and Back to the menu, then ends the level and enters initials by tapping ▲, a letter, ▲ and OK (BBA; 44 px buttons, the pad in view: `mobile-results-entry.png`), then the results buttons must fit and not overlap in portrait and landscape
(`mobile-results.png`, `mobile-results-landscape.png`, the board inside the viewport in landscape; `soundButtonProblems`, #3020: the corner's sound button covers no results button at any scroll at 360x640, 568x320, 844x390, 390x844, 390x664 and 750x342) and the share menu must pass the same checks, bar the clipboard, in landscape and at 390 px portrait and in Safari sideways (750x342, #3326: the buttons too; upright at 390x664 the buttons are checked scrolled to, since the full card runs past the screen, #3327; `mobile-results-browser.png`, `mobile-results-browser-side.png`) (`mobile-share-landscape.png`, `mobile-share.png`, `mobile-share-browser-side.png`; headless Chromium has no share sheet, so the phone gets the menu); with `navigator.canShare` / `share` stubbed to take files, Share must send the sheet one 1080×1920 PNG named after the level and score with the line and the `share_image_native` link, and open no menu (#272), and a second tap while the stubbed sheet is still up must not call `share()` again (#374); then starts level2 and goes back to level select: on every music
switch (there, title → level, and the `audio` step's) the incoming track's first note must land before the outgoing bus has
faded to 0 (`audio().music.fades` log each ramp's start and the incoming `firstNote`; tracks start on the next beat, `musicBus.ts`).
A `settings` step opens Settings from the title (`settings.png`: the card inside 1280×720 with the four quality
options, Aim assist's Off / Normal / Strong (#1286), two volume sliders and five switches, the last row the "Internal device" toggle, #446; the pause menu's Settings has
no such row), picks Low and a music volume (first, #1327: the title behind the card renders at its cheapest for the rest of the step; from there the scene is held undrawn, `holdDraws`, #3182, but for the screenshots, the first Med / High / Low cycle and the ride's loading), checks Controls (#998: `settings-controls.png` is the Pause key's prompt; Esc there backs out of the prompt and not Settings, P binds and saves pause, Reset clears it; at 390 px wide, `settings-phone.png`, the card with Controls doesn't scroll sideways), turns that toggle on, cycles Med / High / Low three times
and fails if the renderer's GPU textures grew over the last two cycles (each change rebuilds the post composer, #249),
closes with Esc, and requires both to survive a reload and the title's "Internal device, not tracked" marker to show after it.
Before Controls it checks Aim assist starts on Normal, picks Strong and turns Large crosshair on (`settings-comfort.png`: the Comfort
group with both rows, and Reduced camera motion, #1823, off by default and turned on); all three must survive the reload, and the title's reticle come back ~77 px wide (48 × 1.6). After the reload it rides level 1 with Reduced camera motion on through `SPEED_SCAN`'s points: the view's horizon (`cameraPose().roll`) within 0.5° and no FOV kick at each, at least one point with the seat banked 5° or more, and `settings-steady-ride.png` at the most banked. A `quality` step loads the first level at device dpr 2 with the default quality and with
`?quality=low` (any preset name works as a URL override and is saved like the setting) on the same seed and frozen
track point, each held at the level's start from its first frame (level timer, game clock and ride at 0, so no enemy flies in
however long the level takes to load) and counted once its draw count has held for 5 frames (`waitDrawsSettled`, #972: the same counts on
any runner): low must render at dpr 1 with no contact shadows and fewer draw calls (`<id>-low.png`).
A `levelSelect` step (which also picks a gun finish by keys, #2560, `levelSelect-finishes.png`) seeds saved progress (3★ + 1★), two of the first level's medals and leaderboards, reloads the page, opens the level select (`levelSelect.png`; the page at `?quality=low`, #1327; from there the scene behind the boards is drawn only for the screenshots and the launch, `holdDraws`, #3182)
and requires one card per level plus the Daily card, each top's initials on its card after the reload, the right locked count and `★ x / 15` total, every card
inside 1280×720 with no sideways scroll, exactly one medal ticket out (#978: the focused card's, its three feat lines inside the viewport and over no card, switch or Back, at open and after ArrowLeft), the crosshair drawn over the screen and the 3-star first level's Night Ride switch on its board's top corner turning that board to night (#1057, `levelSelect-night.png`), the board wall at ten worlds (#1191: reopened with the hook's `setExtraWorlds` stand-ins up to ten on `LONGEST_DAILY`, a day with the longest Daily line (#2800), every card inside 1280×720, none over another, ArrowRight from the first reaching every world and both booths, `levelSelect-wall.png`), the same day's wall with none, half and all of the rides at three stars and two medals (#2940: every board whole at 1280×720, 1366×650 and an iPad's 1180×820, 1133×744 and 820×1180 (#3076), none wider than its place, the mode tickets, Pass the Gun and the Spotter's Book in sight at all but 1366×650, no text under 12 px, and ArrowDown in a 1366×560 window scrolling the lower board whole into view, `levelSelect-starred-<size>.png`), the header's sound button (#2773: at seven window sizes with all rides locked, some open and all open, scrolled from top to bottom, one button that covers no card, plate, ticket or text, and the prize count on one line), and keyboard-only play (arrows move focus, Enter on a
locked card does nothing, Enter on an open one plays the launch transition and starts that level);
the phone run checks its cards fit 390 px and every open card has its medal ticket or the plate that opens it (#3145).
An `ending` step (#2464) reopens the campaign's ending from the level select of a save that has seen it (`ending-<page>-<size>.png`): its three pages on a desktop,
out to the level select on its own, on an upright phone skipped by a tap and by Escape (which must not go on to the title), and the reduced-motion still page; the star count must be the save's, and with the ending's plate up each prize-shelf hook keeps 13 px at 960, 1024, 1180 and 1280 wide (#2580). Pages are noted by a `MutationObserver` as they come up, so a slow screenshot cannot miss one (#2489).
A second page holds the level core back and fails the park's chunk (#2486): Back before the core arrives must stay on the title, the open ending must have its Levels button focused, a held Enter
must not close it, and the stale reload must wait until it closes.
A `daily` step (two fresh pages, no `?seed=`) clicks the Daily card: the run must be today's `daily()` level and seed in
daily mode, a second load must give the same `spawnDigest()`, the results must show the Daily badge, New best, the day's stamp on the week's card (#2625), no Next Level and no initials entry (the campaign boards stay empty),
send the new best once to the stubbed online board with `daily` = today and the last initials and show the day's World board it answers (#854, `data-source="today"`, `daily-results.png`); the second load's
run, with the stub answering 503, must show no board, New best and save the local record (`daily-results-offline.png`), and no ghost crosshair
(#1042). Each load kills its nearest enemies until the run has a score (`scoreSomething`, at most 20 s, else a `scored nothing` failure; #1074). The first load's run fetches the day's ghost from the stub (`?ghost=1`, once, for today), which aims at the shot step's
`GHOST_AT`: its ring must show there, translucent (`daily-ghost.png`), and the new best must go up with a ghost of its own
( its score cards `daily-card.png` / `daily-card-story.png` carry the Daily badge and date), save today's best and a 1-day streak without changing the campaign saves, and Replay must keep the seed.
`--daily-date <YYYY-MM-DD>` moves every page's clock to that UTC day (`Date` only, still running), so `--steps levelSelect,daily --daily-date 2027-01-10` plays the last world's Daily on a campaign where it is locked (#2125; the rotation is `DAILY_ROTATIONS` in `src/levels/daily.ts`).
A `bossRush` step (#1011, nightly) first plays the run that opens both modes (#2356): every level but the first has two stars, the locked ticket must name that ride (`modeOpens-tickets.png`), and a scored run on it (`setScore` + `endLevel`) must show a line for each mode on the results (`modeOpens-desktop.png`, `-phone.png`, `-phone-landscape.png`), the Boss Rush's Play starting it. Then it saves a star on every level (the Grand Tour's ticket stays locked), opens the Boss Rush ticket on level select, checks the first stage shows no wave enemies, beats its boss (`summonBoss` + `bossHit`), must move on to the next level's stage with the time carried, the death-effect pool kept (`deaths().disposed` unchanged, #2395) and the HUD's "Boss 2 of N", then runs the timer out (`timerStep` 1): the rush's results (`bossrush-results.png`) must read 1 boss beaten and offer Replay, with the campaign saves, boards and the Boss Rush best untouched.

A `calledRule` step (#2516, nightly; then a One Chain that loses its chain, #2566, and a Mirror Ride on seed 1337 where a click on an off-centre enemy must hit, #2652) calls a house rule on a finished ride by a stubbed gamepad, then by mouse and keyboard (`rule-*.png` at 960x540, 844x390 and 390x844): no switch before the
ending, the rule over the start, results that leave the campaign's save, boards and ghosts as they were, Replay under the rule and Levels without it. The pad must also get from the gun-finish plate to the ending's (#2580).
A `together` step (#2693, nightly) opens the same page, finds no Start without a pad, then plays 10 s of level time with the mouse and a stubbed pad both holding fire (`together-*.png` at 960x540 and 1920x1080): both hit, the pad's popups in its colour, a pad pulled out (as the world loads, and mid-ride) pauses and says so, the board shares out the hits, the save untouched, the pad aiming at the wall again.

A `race` step (#2944, nightly) rides level 1 against a saved best and its timeline (`race-*.png` at 960x540 and 390x844): behind, in front (paused inside the moment, #2958), behind, in front again, ahead, through a pause, the results' line, then a damaged timeline.
A `passGun` step (#2623, nightly) plays a two-player round from the level wall to its board (`pass-*.png` at 390x844, 844x390 and 960x540): one seed for both, the save untouched, Again on a new seed with the order turned round, and nothing left by a reload.
A `book` step (#2656, nightly) opens the spotter's book on a save from before it (its Hidden Gold in place, the rest empty), shoots level 1's fireworks on a Night Ride and finds them on the results and, after a reload, in the book (`book-*.png` empty, half and full at 390x844, 844x390 and 960x540).
A `fair` step (#2653, nightly) opens the title on 31 December with `?e2e=1&fair=2026-12-31` (`fair-new-year-*.png` at 960x540 and 390x844, bursts held): the showman's line inside the screen, fireworks in view, PLAY into a run;
1 January under reduced motion with no fireworks; and a page without the hook half an hour into Auckland's 31 December, dressed by its own clock. `&fair=YYYY-MM-DD` sets the title's date on any `?e2e=1` page; without it such a page is an ordinary day, so no other check changes on a dressed date.
A `dare` step (#2559, nightly) opens a shared link to a world the visitor hasn't opened (`dare-*.png` at 960x540, 390x844 and 844x390): the title's line, Enter into the sender's seed, the HUD's score to
beat, the results' answer short and won, Replay with the dare and Levels without it, an empty save after both, Skip the Dare, and a broken link's ordinary title.
A `grandTour` step (#1299, nightly) saves 2 stars on every level, opens the Grand Tour ticket, plays the first world with the model player (`autoFire`) until it scores, runs its timer out (`timerStep`) and must move on to the second world with the score carried, no boss spawned on the first and the second's world chunk requested before the switch; then `startTourStage(last, score)` jumps to the last world (`grandTour-stage.png`: the HUD's `World 10 of 10, …` strip and the carried score), pauses there (`grandTour-pause.png`: the pause card shows `World 10 of 10` and no stars), beats its boss (`summonBoss` + `bossHit`) and must reach the tour's results (`grandTour-results.png`) with the score saved as `grandTourBest`, campaign saves and boards untouched.

`?e2e=1` skips the loading screen, the intro and the Ready / Set / GO countdown (runs start in `playing`); a `countdown` step
loads the first level with `?e2e=1&countdown=1` (#674): the loading screen must show (`loading.png`) and hold until the shader
warm-up is done, then the intro must run its fixed length before Ready (`intro.seconds`, `INTRO_HANDOFF_SECONDS` late by at most two
of its frames; `level1-intro.png` as it runs), then the countdown must show (`countdown.png`; it plays over the tour's last
`COUNTDOWN_LEAD_SECONDS`, timed on the intro's clock, so GO lands as the camera does; `holdFeedback` is set before the start, so it parks on Ready however long the intro's frames, #1937),
a press during it must fire nothing (also when held on into `playing`), the timer must hold,
the intro tour (every level's `ride` step also checks its whole path against the scene as drawn, `introSweep()`, #2810: it fails, naming the progress and the object, when the camera flies through something, comes within 3 units of it, or something within 40 fills 90% of the view); its pose (#328, #675, pinned with `introAt`, which holds the camera on its path in any phase short of the results) must start high
over the seat (`intro.height`) and end exactly on the ride's start pose, where the countdown
sits (`intro.seatOffset` / `seatAngle`; the real intro's `goOffset` and longest frame are reported), a replay (`restartLevel()`) must go
straight to the countdown, where a tap after 1 s (Ready held by `holdFeedback`) skips to `playing`, a new start of the warm level must
pass the loading screen at once and a tap must skip its intro (`intro.skipped`),
and leaving a level mid-warm-up must log no error (#646: level select must first unmount the level, `levelReady()` false, waited for on the event under the first warm-up's 180 s bound since a 2-core runner's slow frames starve that transition and a start before it commits remounts nothing; the remount's first `shaderWarmup` write must be a warm-up under way, not `done`, and the step leaves on that write; `unmountMs` and `leftDuringWarmup` in `results.json`); after it, the first shot + kill must compile no new shader program
(`programs()`; the longest frame is reported). The step also prints the startup timings (`initTimings()`: boot, first title
frame and PLAY from navigation; level mounted, env baked, warm-up done and first `playing` frame from the run's start) and writes
them to `results.json` (`initTimings` on the `countdown` entry); no thresholds, software GL. A `speed` step holds the first level (or `--speed-level <id>`) at top speed on the most
banked of ten sampled track points (plus, on a v2 ride, the hook's `rideFastest`: 1.5 s before its top speed) where the scan saw wind streaks (held opacity > 0.05, else the point with the most; picked by the streaks measured, not by speed, #913; the scan is in `results.json`): the wind streaks must show and the rail rumble shake there, the camera must bank ≥ 1° at the most banked of the scan's points and the held re-ride (each point's bank is the most over its hold, since a jump resets the rig and its bank eases in; a slow runner's scan can under-read them all, #1479), and GO's launch must have shoved the view (`cameraWeight.feelMax.launch` > 0.3, #697; the step waits for the shove to pass its peak before its first jump, which resets the rig) (`speed.png`). From the shove on it holds the level timer (the scan outlasts the 60 s run on a slow runner) and fails if the run left `playing`. Each point's speed and streaks come from its fastest frame as the page recorded it (`cameraWeight.peak`, reset with each jump), and each frame rides at most 0.25 s of game time (`rideRate` 1, `timerStepMax`), so a slow runner's sparse polls and long frames can't step over level 1's short top-speed stretch (#1929). On a level with a
tunnel (#332, the hook's `tunnel.spans`), it then freezes game time, rides to the first one's approach
(`<id>-tunnel-entry.png`, not blank) and 75% of the way through it (`<id>-tunnel.png`): the car must be inside (`tunnel.index`),
at least 35% of the frame dark and some of it near white (its lights). In a mirror tunnel (#1369, the hook's `mirrors().panels`) it then
lets the level timer run to 14.5 s (the tube's balloons hang from 14 s), rides back to the same point, waits for a reflection,
shoots one with `shootReflection()` and wants exactly one panel shattered (`mirrors().shattered`) and the score unchanged
(`<id>-mirror-shattered.png`).
On level 9 the ride step also shoots the clouds parted (#1400, the hook's `cloudHole`): with game time held it jumps the car
just past the corkscrew, where the hole is full (`<id>-hole.png`, not blank, `cloudHole.radius` > 0, its draw calls in `results.json`
`cloudHole`), then back to the ride step's moment, where the hole must be shut again.
When level2 is in the run, a `wave` step rides it to the crow wave: its `wave:incoming` tell (screen-edge pulse +
label, noted by the page as it commits, among every banner card: an earlier wave's can still be exiting) must come before the wave, on time by the level timer (`waveTellSeconds` ahead; the whole ride goes in settled steps,
`settledSteps.mjs`, so a slow frame can't land both together and the crows counted are the same on any runner, #3069), the run is paused and resumed in between (the level timer is held on the tick the tell fires, so the pause lands in the gap on any runner; that hold is set before the run starts, which plays while its scene loads, and the step fails if the timer moved or the wave came before the pause; no tell or wave may fire twice), then the V flies in and is frozen for `level2-wave.png` (≥ 5 crows on screen, none within 40 units).
When level2 or level4 is in the run, a `weather` step rides it to its weather pulse (#798, `EnemyWave.weather`: the
sandstorm with level2's first crows, the blizzard with level4's snowmen; when, how long and its `peak` from `levels()`'s `weather`),
3 s after its wave arrives, or just before its height when it builds longer (level4's blizzard, to the airtime crest, #1384), and freezes for `<id>-weather.png`: the pulse at full strength (`weather.envelope` ≥ 0.9; ≥ 0.75 for a storm still building),
streaks drawn, the fog closed in from the biome's own, at least 3 enemies on screen; then plays on until it clears,
when the fog must be the biome's own again. Its line reports the shader programs compiled past the warm-up (+0: the
streaks' material is in the scene from the start, at 0 instances).

When level8 is in the run, a `bloom` step checks its Bloom (#1418, `jungle/bloom.ts`): the game frozen, the car put
just short of the temple passage's east door (`level8-bloom-before.png`, the hook's `bloom.growth` must be 0) and then
in the grown nave over the helix (`level8-bloom.png`, growth 1), neither frame blank. Its line reports both growths and
the shader programs compiled past the warm-up (+0: the nave's meshes are in the scene from the start, grown by a uniform).

When level1 is in the run, an `audio` step plays its sound from the title on, the level timer held (`holdLevelTime`: a slow run timed out under the checks, which read the results score, #2546) (the score engine and the arcade SFX, the game's only engine since #416): a click must unlock audio and start the
title score, the level score must crossfade from it, keep its long-lived node count flat (≤ 150) and advance, run `audioBurst(64, 32)`
on the arcade SFX twice (never more live sources than the budget: counted from each source's start to its end, steal or `onended`; voices stolen, SFX node count flat, nothing thrown or dropped), duck with time frozen,
follow the combo with its intensity layers (time frozen, `primeCombo(8)` → 2, `primeCombo(15)` → 3, `primeCombo(100)` → 7 (#2724), held through the pause, `primeCombo(0)`
→ back to 0 through 2 or 1, not in one cut), hold its song position while paused and resume there through the pause menu's Resume, whose Ready / GO must play its two countdown sounds while the run is still paused (#246: `sfxVoices.ui`), then crossfade to the results score (the cut its stars pick, `results-win` or `results-lose`, #792; the summary prints which), and on to the title score on level select without opening a level score on the way (#236); then a Night Ride must play its own take (`level1.night`, #2471) through a pause and a restart, the day's score by day and the next level's after it, each alone; with no page errors or dropped sounds.
When level1 is in the run, a `boss` step summons the Golden Blimp (`summonBoss()`): the tell and `boss:spawn` must fire (a summoned boss stays `incoming`
until BossBase has run its tell a frame, so the tell runs too, and its `BossSpec.tell.event`, `boss().tellEvent`, must reach the bus: level2's
`scorpion:burrow`, level4's `aurora:intensity`, level5's `eruption:start`, counted in `bossEvents.tell` from the step's start, since level4's
ride-keyed tell is due on the jump to `summonAt`), the
hull must be ≥ 15% of the frame wide and ≥ 1 balloon on screen (every boss is summoned into a ride frozen where it stands, and
moved alone until its first phase is on screen, at most 20 s: the blimp places itself off the camera's heading, which riding on
through its arrival had turned away from on some runners, #905), with the boss bar clear of the HUD (`level1-boss.png`; a bar that never shows prints the phase, the screens mounted and the `runLog`, #938), only the balloons exposed; a real
bullet must hit one (fired with `bulletsHitOnly: 'boss:'`, so no regular enemy crossing its path from the muzzle can take it: #1046, a bird in the way took the shot) and, unless it broke the part, show its small points popup clear of the weak point (`<level>-boss-hit.png`, #2252), `bossHit` clears them (in rounds of 0.5 s while a weak point is shut for now, `retract`: level3's pads while their arm slams, level6's snakes coiled between strikes, #1059; level6's second four too) and must expose only its gas cells and gondola (`level1-boss-gondola.png`; the step rides to the tow first, `rideTo`, since they show only once the blimp carries the car, #1426: `level1-boss.png` is the car hanging under it), then defeat it:
`boss:defeated`, one kill per weak point and the big score popup over the confetti (`level1-boss-down.png`). On a level whose `BOSS_CHECKS` entry sets `killCam` (level1) the step then ends the run: its results must show the kill-cam card (#1309) with a clip of at least one frame, its kill frame inside it and the card's canvas not blank (`level1-killcam.png`, the card alone; `killCam` in the boss's `results.json` entry, with the capture's frames and mean ms). It then presses the plate under the print and plays the video it downloads (#2692) in a browser of its own, each picture grabbed once the player has presented it (#2997): 4 to 8 s,
720 px or more on the short side, under 6 MB, the right file ending, first and last pictures neither blank nor alike (`level1-clip-first.png`, `level1-clip-last.png`; `killCam.clip`). A clip problem names the file, its size and type, the frames drawn while recording (`killCam.clipDraws`, #2827), the card's brightness after it and whether the game's graphics were lost; "the player had no picture to draw" is the playback, not the file. The phone run
resumes after its Pause tap with the boss summoned: the bar must sit inside the viewport and clear of the HUD in portrait and
landscape, full screen and in Safari (390x664, 750x342, #3326; `mobile-level1-boss.png`, `mobile-level1-boss-browser.png`, `mobile-level1-boss-browser-side.png`). Level 1's step first shoots the catch (`towShots`, #1888): summoned in the "Hold on!", the rails' gate ahead and the grapple
coming down (`level1-tow-approach.png`), then the car just caught on the line (`level1-tow-caught.png`). Once the
Blimp is beaten its `handoff` (#1890) rides on to the tow's end: the car set down on the rails and the hook letting go
(`level1-tow-release.png`, `bossEvents.release`), then the crash right of the track (`bossEvents.crash`), with the wreck's centre
in the view (`boss().box.centreOnScreen`) in `level1-boss-down.png`.
When level2 is in the run, the same `boss` step summons the Giant Scorpion: after 2 s of game time (it bursts out of the sand)
≥ 4 of its claws and tail segments must be on screen (`level2-boss.png`, only those exposed), and once they are broken only the
stinger on the bare stub (`level2-boss-stinger.png`) before it collapses into the sand (`level2-boss-down.png`).
When level3 is in the run, the same `boss` step summons the Kraken: after 3 s of game time ≥ 3 sucker pads must be on screen
above the water (`level3-boss.png`, only pads exposed), and after the pads go the head must surface with only its eye exposed
(`level3-boss-head.png`); then the step frees the whale (`freeWhale()`), rides under the sea and steps the boss until
the whale's ram holds the eye open (`whaleRescue().ramHeld`, #1486, `level3-boss-ram.png`), before the eye is shot and it sinks in a splash (`level3-boss-down.png`).
When level4 is in the run, the same `boss` step summons the Yeti: after 4 s of game time (it climbs its ridge, roars and
throws) both fists must be on screen and ≥ 1 snowball in flight inside the frame, not on its edge (`level4-boss.png`, only the fists
exposed; `boss().projectiles`, each within 0.9 NDC). The Yeti picks its ridge off the rider's place, so the step summons it with the
ride frozen at `summonAt` (0.53 of the lap) and then holds the camera at `rideTo` (0.5), a little back, where its lob stays in the
frame: the same view on any runner (#920; riding on through the arrival, the wall clock set where it landed).
`projectileHit()` then shoots every live snowball: one kill and one combo step each, the boss's hp unchanged (they are left out
of the per-weak-point kill count). Once the fists are broken it roars at once and only its chest is exposed
(`level4-boss-chest.png`; between roars the chest is retracted) before it topples backwards into the snow (`level4-boss-down.png`).
When level5 is in the run, the same `boss` step summons the Magma Titan: after 3 s of game time (it climbs out of the lava
and beats its chest open; the heart is retracted between beats) both shoulder vents and the heart must be on screen
(`level5-boss.png`, only those exposed), then only the crown of lava on its head (`level5-boss-crown.png`) before it goes
black, flashes and bursts into lava chunks (`level5-boss-down.png`).
When level6 is in the run, the step first rides the coaster to 0.59 of the lap, as she arrives (`rideTo`: the run up the hall at her face; the Medusa stays in the Starr
rather than coming to the rider) and summons her: after 2 s of game time (she has risen out of the star) at least three of
her first four snakes must be on screen (`level6-boss.png`); it clears them, lets her second four uncoil (`midPhases`: a
phase between the first and the last) and clears those, then her stare, where only its two snakes may be exposed
(`midShots`, `level6-boss-stare.png`, #1752), then only the crown snake is exposed (`level6-boss-crown.png`;
with her ducked back into the star for it (#856) it then rides to 0.627 and 0.64 of the lap, `level6-boss-pass-63.png` / `-64.png`, the turn away round her shoulder; the checks and their lap fractions are in `e2e/bossChecks.mjs`, held to each boss's arrival on the ride by `bossChecks.test.ts`)
before she laughs and sinks back into the star in a chalk burst (`level6-boss-down.png`).
On level8 the Temple Guardian lays its head across the finale's straight once its eyes break (#1419): the step waits for its
heart to open (`level8-boss-lowered.png`), rides into its throat (`lastShot`, `level8-boss-inside.png`, failing unless the
heart is on screen from there) and beats it inside, so `level8-boss-down.png` is the burst round the car.
When level9 is in the run, the step rides to 0.8 of the lap (`rideTo`: the finale's run east) and summons the Storm Roc:
its wing gems are the first phase (`level9-boss.png`), then only the chest gem (`level9-boss-chest.png`). Before its pass shot it
breaks the finale's first breakable span (`breakAt: [0.843]`, `breakTrackAt`, as a rock landing there does; a fraction
with no span to break fails the step) and rides onto it, `level9-boss-pass-84.png`: the rails gone under the car. The Roc's
kill ends the run (`endsRun`, #1498: the results come up 2 s of level time after it), so through the defeat the step holds
the level timer (`holdLevelTime`, put back as it found it), so `level9-boss-down.png` and the defeat's checks still see the run.
Every boss must fit its fight window (#452: the boss arrives at 40 s of the 60 s run): the game seconds it moved before
each phase was on screen plus every weak point's hp at 2 hits a second must be ≤ 20 s (`fight` on the summary line), or
the check's `fightSeconds` when its level brings the boss earlier (level3's Kraken at 38 s: 22 s; `bossChecks.test.ts` holds it to `bossAt`).
When level1 is in the run, a `pickup` step checks its 2–4 weapon pickups (`pickups()`, the second the world's own gun, #2411), parks the coaster behind the first
(spread) with time frozen and shoots it with a real bullet: `weaponState()` must report the spread gun, the next pull must
count 3 shots and draw 3 bullets (they hit nothing, `bulletsHitOnly`: a balloon round the rider took them, #2997), and `level1-pickup.png` holds the three in flight with the `.hud-weapon` badge clear of the HUD;
the pickup must hold through a pause, expire on game time, and a restart must bring back the blaster and every pickup.
A `split` step (nightly, level1; #1608, #1635) rides the level in settled steps (`rideRate` 1; 1 s steps until a balloon animal is on
screen, then 0.1 s) until one is shootable well inside the frame, pops it (`popBalloonAnimal()`) on a settled frame, holds game time
until its loose balloons are all out (`looseBalloons()`) and freezes 0.5 game seconds after the pop: all three must be out and on screen
in `level1-split.png`. On the settled grid every run pops the same animal at the same level time (16.3 s) and freezes at the same
moment; its earlier wall-time polling at a 3× clock drifted by up to a second and lost the bunch off screen in 2 of 5 runs (#1917).
For each level with a turned-over ride in the run (`STEP_LEVELS.night`: #829, #880, #994, #1296; level 7's Sunrise Ride and level 10's Day Shift, #2769), a `night` step (nightly)
rides it (`startLevel(id, seed, 'night')`, `variant()`) to the ride step's moment: the run must be `night`, the sky band (top 30%)
dark (`NIGHT_CHECK.maxSkyLuma`; brighter than it on level 7's Sunrise Ride, not checked in level 10's cave), the enemies as readable as the ride's probe asks (`<id>-night-enemy.png`) and the scene inside
the level's `scene` budget (`<id>-night.png`); its line ends with `programs after warm-up: +N` (failed under `--gate-programs`).
The step looks at that one moment; `npm run review -- --level <id> --night` rides the whole Night Ride, and `npm run review:table -- --night`
sets them all beside their day rides (#2329).
When level6 is in the run, a `switch` step (#702, on the PR in the `level6` shard) checks the shoot-to-switch junction
(`trackSwitch()`): it starts the level held at its start from its first frame (`timerStep` and `rideRate` 0 until
`levelReady`: ridden on the frame time, a slow runner's car passed the sign while the scene warmed up, and a switch the car
has passed is closed for the run, #779; `open` is false then), parks the coaster behind the V2 sign with time frozen
(`level6-switch.png`) and shoots it with a real bullet, which must set the hard way and ride the V8 branch at the junction's middle (`riding: 'hard'`, `level6-switch-hard.png`);
a restart must set it back, and a run that leaves it must ride the easy way with the switch closed by then.
The hard route's own wave (#720, `trackSwitch().branchWave`, read from the level's roster so a re-timed fork can't drift from the check): after the shot the level timer jumps to its second, and it must
arrive (its banner) and show at least `BRANCH_WAVE_ON_SCREEN` rats on screen from the branch's middle; at the end of the
easy run, held past the sign, the same jump must bring no such wave, and the run's `totalEnemies` must be the wave's size
under the hard run's.
Then, on the same run held, it checks the Training Area cave's dark section (#752, the hook's `darkSection`: its
`spans`, `depth` and the muzzle flash's light `flash`): it rides to the cave's middle and fires one real shot with the flash
held; the ride must be fully dark there (`depth` 1) and the shot must light it (`flash` > 0). The nightly `dark` step (needs
`switch`) also shoots `level6-dark.png` and `level6-dark-flash.png` there: the frame must be mostly dark (`DARK_SHOT.dark`) but
not blank, its blacklit holds showing (`DARK_SHOT.glow`, saturated bright pixels), and the flash must brighten it (`DARK_SHOT.flash`).
These frame captures are nightly only, like the tour's (#766: the dark shots took the `level6` shard's
`switch` step from ~90 s to ~260 s on a 2-core box). The ride no longer goes through the Tree's gap (#926), so there is no gap still.
**Settled steps** (#471, `settledSteps.mjs`, its contract pinned by `settledSteps.test.ts`): the ride and the pacing run advance level time one fixed step on one frame,
then hold it (`timerStep` 0, set again on every held frame and from the stepper's start, so level time never runs on the frame time before the first step: #1557, the ride cleared it and a slow runner's level 8 reached its steps' grid up to a second late, 10 enemies on screen against 6) until React has gone quiet (no commit on a held frame, and a message posted on the frame before
answered, and no render task or commit pending on any React root, #1582: a concurrent render that yields goes on in a task posted after that
message) and at least `MIN_HELD_FRAMES` (3) frames have passed, and only then take the next step (#1107: on the first quiet frame a boss's
weak points could still stand where the step began, and level 4's pacing share moved 4 points between a local session and CI). What the pacing
run counts must not depend on wall time either: the kill pop, the pickups' bob and the camera shake's wobble run on the game clock or a fixed
sequence, and the death debris, which ages on the frame's time, is `userData.seeThrough` to `sight()`. Under the stepper a scene's ambient motion (mist, falls, sky, water, fire, trees: `sceneSeconds`) runs on the game clock, its stepped motion (the fair's rides, level 8's creepers, a set piece's age, level 7's traffic, every world's chain light) on the level step (`feedbackSeconds`), never on the audio clock (`levelStepped`, #2849), and a death burst's sparks on a seed of where it went off, so the flicker probe and `sight()`'s occluders (the Ferris wheel) see the same frame every run (#2211: level 8's flicker read 6–10 and level 1's targets moved run to run). Waves, enemy mounts, fly-ins ending and boss arrivals go through React state
and land a frame or more after the frame that caused them, more frames on a slow runner; on fixed steps alone that moved
enemies by whole steps, so the ride shot's enemy count and the pacing gaps differed run to run and between a local session
and CI. React reports commits to a devtools hook `newPage` defines before the page loads (`ctx.addInitScript`). Bosses move
on the game clock (`core/gameClock.ts` `gameClockStep`), never the frame's delta, so they keep pace with the level too.
A `pacing` step (#450) rides every level's whole run, GO to the end (a boss win with nothing left ends it early, #961: `samplingCutShort`), in settled steps of `--pacing-step` level seconds
(default 0.5, so the run is the same on any runner; `rideRate` 1, the ride a 60 fps player gets), the level time never held,
played as a player (#925): `autoFire(true, PLAYER_HITS_PER_SECOND)` lands 3 hits a game second on the nearest targets
`sight()` counts shootable, on the game clock (each through `processHit`, the only path that hits; the shot's look is `showShotAtNDC`, no colliding bullet; on a Flash Freeze level a standing statue on the eye→victim line takes the hit instead and shatters, by the bullets' own rule, `bulletMotion.hot.ts` `nearestIceOnSegment`, counted as `sight().freeze.blocked`), fired once
each step has settled, just after its sample (`autoFire(true, rate, true)` + `playerFire()`, #1273: the sample reads what the rider faced, the next one what the hits left; fired on
the frame after the step, the hits saw a target whose registration that step had started on one run and not on another, and level 6's Medusa fight stalled on CI 1 run in ~20), so a stretch a player clears goes empty as it would for them (unfired, the
leftovers of earlier waves filled the gym's empty stretches). In a crosswind gust (#1398, level 9) the player leads into the wind: it aims the shot's look at the target's lead (`AimSystem` `projectLead`, as touch aim assist snaps to it), so the tracer bows onto it, and counts a "Read the Wind!" hit (`readsTheWind`) when that bend carries the shot outside the target's radius (`sight().windReads`). Every step the page records level time (unrounded), `sight()` (#925, `src/testing/lineOfSight.ts`:
the live enemies and exposed boss weak points the rider can shoot, inside the view, at least `MIN_ENEMY_PX` and with a clear
line from the camera to its origin or to the middle of what draws it (a ground enemy's origin is its feet, #937); those hidden (an enemy by the world, solid-looking lava or the boss; a boss's weak point by the world alone, #2442) and the specks too small to read are counted apart, `hidden` / `specks`; on a Flash Freeze level (#1381, level 4) a standing ice statue (`e2eFreeze.standing`) is counted neither as a target nor as cover: the enemy behind one is a shot away, the shot that shatters it), 
`rideProgress`, the boss's stage and whether it is framed, and whether a wave tell (the 1 s before a wave) or the boss tell is
on. (Until #925 it counted `stats().onScreenEnemies`, every live enemy whose centre projects into the viewport, and passed
the gym's ride with stretches where every enemy was behind a wall or a speck across the hall.) Pure `pacingMetric.mjs` (`pacingMetric.test.ts`) turns that into `noTargetShare` (share of
the run with nothing on screen) and the gaps (`longestGapSeconds`, `longestGap` with its start time and track fraction,
`gaps` of 1 s or more); the first 2 s after GO and the boss tell are meant to be empty, so they count neither way and end a
gap. It prints one line per level (`level2 pacing: no target 7% of 60 s, longest gap 2.0 s at 4 s (track 0.03)`), a fingerprint of the
run (`pacingFingerprint`, #2527, a step at a time to 20 s, then a hash every 5 s: compare two job logs' lines to find the step where one seed's runs part) and
writes `e2e-results/pacing.json`: those metrics per level plus a `timeline`, one row a level second (`t`, fewest and most
targets on screen `min` / `max`, `track`, `waveTell`, `bossTell`, `bunch`: the most in one aim-assist circle; in a boss fight `bossPhase` and `bossParts`, the phase's standing weak points as `id hp verdict`, the verdict `shootable` / `offscreen` / `tiny` / `occluded` / `retracted` / `unregistered`, from `sight().boss`, #1273), which is where to look for where a gap or a bunch is; a run that fails with its boss standing also prints the fight to the log, a line each time its phase or a weak point changes (`bossTrace`). Each step gets a
wall-clock deadline (#535): a step still held after the frame deadline (`--seconds` × 4 s; the first step the level's 60 s
load on top) fails with `never settled: step N held … frames` (React committing on every held frame) or `the level registered no
waves` (`nextWave()` still null), and the ride step stops at that same deadline with the same no-waves line instead of
holding for it. Overgrowth (#1415): a level whose `levels()` entry has `overgrowth` fails a run that cut none of the
creepers it grew, and any other level fails one that grew a creeper (`overgrowth()`: grown, cut, snagged and the seconds of
ride the snags cost, reset with the run; `npm run review` prints the same line). A level over
its `budgets.json` `pacing` ceilings (`longestGapSeconds`, `noTargetShare`) fails with the gap named (`longest gap 9.0 s at
7.0 s (track 0.03) over budget 3 s`); only the Director lowers or raises them. A level whose entry names `knownOver: "#<open issue>"` only
prints a WARN line until that issue lands; with `knownOverOnly: "boss"` only its boss floor warns and its gap and share still fail (`pacingGate`). A level whose entry has `bossFramedShare` also fails when its boss, from its arrival
to the end of the run (at most `BOSS_FIGHT_SECONDS`), has a shootable weak point less than that share of the time
(`bossFraming`: `the boss was shootable 2.0 s of its 20 s fight (10%, floor 60%), longest out of sight 16.1 s from 43.0 s`).
**Challenge** (#1058, `challengeMetrics`, `docs/RIDE-KIT.md` rule 9): the same run also measures how hard it was for the model player and
appends it to the line (`score 186% of max (base 72%), killed 92% (120 of 130), bunching p90 3 (4+ for 6 s from 12 s), boss down in 7.5 s`), in
`pacing.json` as each level's `challenge`: `scoreShare` (final score over `maxScore`, the stars' ratio: the combo multiplier takes it past 1) and `baseScoreShare` (the kills' points before the multiplier, `runTally().basePoints`), `killShare` (`__SC_TEST__.runTally()`: enemies
killed over enemies that came into play, golden balloons, bystanders and weak points apart; its `squads`,
`{ all, spotted, fled, blind }`, counts level 7's spotter squads (#1404) and which called the car, climbed out after or went blind), `bunchingP90` (per level second the most
shootable enemies in one aim-assist circle, `sight().bunch`: 44 px of a 720 px view, props such as Free the Whale's floats left out, #1380; the seconds' 90th percentile) with `longestBunch`
(the longest stretch with 4 or more), and `bossSeconds` (arrival to defeat; null when not beaten). `budgets.json` `challenge` holds the
limits: `_default` (`baseScoreShareMax`: the final score's combo multiplier takes it to 1.7–4.3 times `maxScore`, so the ceiling is on the base share; `bunchingP90Max`, `bossSecondsMin`) under each level's own entry; a level over them fails, unless its
entry names `knownOver: "#<open issue>"` (a WARN `too easy` line; its own key, so it never excuses a `pacing` ceiling) (`challengeGate`).
The ride review (`npm run review`, `scripts/rideReview.mjs`) is the same count with screenshots, autofiring: look there for
why. It also prints `wave cards:`, the share of 0-38 s with a full-size wave card up (`cardMetrics` on `waveCards()`: the `card` and small `line` on screen; at most 35%, not gated, #2285). Both print how long the run went on after its boss fell (`bossTail`, #1006: a boss win with nothing left ends it 3 s later),
the review as `after the boss:` with the enemies alive at the defeat and at the end. The pacing step fails a level whose run
goes on longer than its `pacing.afterBossSecondsMax` after the boss falls, the encore left out (#2686) (`bossTailProblems`, #2010), and one whose boss arrived and never fell (`bossStandingProblems`, #2033: a boss problem, so
`knownOverOnly: "boss"` warns it while the gap and share still hold).
**Flicker** (#2035, `docs/RIDE-KIT.md` rule 8): on each sampled step the run also draws the scene canvas (no HUD) down to 96×54 in
the settled frame it samples (every held frame from the third on, #2836), rendered without the gun, which points at the last target shot (#3068), and counts spikes on one probe every 0.5 s of level time (pure `scripts/flicker.mjs` `sceneFlicker`, `flicker.test.ts`;
the ride review counts its own run the same way, #2079): a region of the 8×6 grid whose brightness jumps for one step and comes straight back.
Probes taken while the encore (#2686) is up are left out, as every other pacing measure leaves it out. The line ends `level8 flicker: worst 9 / ceiling 9 (bottom 4/8, first at 14.1 s)` (`— over` past it),
`pacing.json` keeps each level's `flicker` regions, and a level with a region over its `pacing.flickerSpikesMax` fails naming the
region and its first three spike times (`flickerProblems`); `flickerKnownOver: "#<open issue>"` warns instead (`flickerGate`).
**Flicker, local against CI** (#3298): the runner's speed does not move this count, the browser did. CI runs Chrome 145, a session's image a newer one (159 in Jan 2027), and a `sin`
another Chrome rounds differently parted level 5's run at 28.5 s: two of the champion's bearers stand exactly as far from the rider, and the last bit of a
float said which took the shot. The model player now breaks such ties by id (`src/testing/nearerTarget.ts`), and the run is the same in both. What is left is under 0.5 of a region's mean luma, so a spike that near a line
of the rule can count in one browser and not the other (`FLICKER_EDGE`): the line ends `; another Chrome could read 10 (top 2/8)` when that could break the ceiling. To read what CI reads, run the step with
`SC_CHROME="$(scripts/ensure-browser.sh --match-ci)"`; compare the two `fingerprint` lines first.
**Boss chain** (#2170, #2182): each sample keeps the run's `combo` and `comboLapses`, and a 2×+ chain that lapses with the boss active or beaten (#2253) fails
(`level9 lost a 40-link chain at 43.5 s with the boss active`, `chainLosses` / `bossChainProblems`); `pacing.chainKnownOver: "#<open issue>"` warns
instead (`bossChainGate`). The model player keeps its chain as a player would: once two more hits no longer fit in the window, an open boss
weak point takes its first hit (pure `src/testing/chainKeeper.ts` `chainAtRisk`).
On a level with belay duty (#1391, level 6) the review prints `belay duty:`, the climbers saved and the whippers with their
level times (`stats().climbersSaved` / `whippers`), and records the running counts as `saved` / `whippers` in each `review.json` row.
On a level with gusts the review labels each gust frame `gust ← 100%` (direction and strength) and prints `crosswind:` with the gusts' seconds, the share of them with something shootable and the "Read the Wind!" hits.
On a level the barker calls (#1367, level 1), `sight().barker` is the Barker's Call paying now (the store's `barkerCalls` at the
store's level time, as `Balloon` scores a kill): `{ colour, called }`, the called colour's name and how many of the shootable
balloons are that colour (each wave balloon registers its spawner-dealt `colour`; golden balloons have none), null between calls,
before the first, from the boss's tell and on every other level. The review keeps it as each row's `barker` and prints
`barker's call: a called balloon shootable in N of M calls; …`, each call's window and whether one of its colour was ever shootable.
A first ride (#2966: a fresh save's level 1, so the default here and in the review) pays the calls before 20 s with no board up; set
`firstRide = false` for the calls every later ride shows, as `showstopperHud.mjs` does.
On a Grid Down level (#1406, level 7) the review keeps `grid()` as each row's `grid`, labels each frame with the city's lit share and prints
`grid down: city lit 24 s N%, …; at the end N%`, the lit share as the blackout crosses the city and after the boss (`(relit after the boss)` once the power comes back).
Besides the nightly, CI runs this step on a PR for every level the PR can change
(`pacing (<level>)` jobs, which `verify` requires; `scripts/ciPlan.cjs` `pacingLevels`: the level's biome folder, or every level for
`src/track/`, `src/levels/LevelRegistry.ts`, `src/levels/configs/`, `src/levels/pacing.ts`, `src/entities/` (spawning, the bosses' framing, #925, and how every enemy moves, #1023), `src/testing/lineOfSight.ts`, the model player in `src/testing/e2eHook.tsx` (#1273) or this metric, #761; and a level whose `budgets.json` `pacing` or `challenge` entry the PR changes, `_default` counting for every level and `_comment` for none, `budgetPacingLevels`, #1090). A level takes 120 steps plus about one held frame each
(~260 frames; ~4.5 min in a 2-core session; its summary line prints both), so run one at a time: `--steps pacing --levels level4`.
`drawCalls`/`triangles` depend on where the camera happens to be (frustum culling,
spawned enemies) and vary run to run; for before/after comparisons use the
camera-independent `scene` totals the smoke also prints (`track objs/tris` = objects
named `track*`; `env=` is the baked sky env map's intensity and bake time; a level
without `scene.environment` fails).
**Perf gate:** sampled with the ride stats at `--seconds` of level time (the scene totals count every visible mesh, enemies included,
so a later moment has more waves on screen). `budgets.json` `scene` holds per-level ceilings on the ride screenshot's draw calls (+20% headroom, since they
vary) and on the scene / track objects and triangles (+15%); a level past one fails with `over budget: scene objs=560 (budget 551)`
(`perfGate` in `results.json`). A level whose entry has `knownOver: "#<open issue>"` only prints a WARN line until that issue lands
(then drop the key). `--no-perf-gate` skips the gate for local experiments. Ceilings are budgets: only the Director raises them.
A level scaffolded by `npm run new-world` (#460) starts with a `placeholder` entry in `scene` and `pacing`: each clean local run of its ride
(or `pacing` step: no other problem, every number finite) records what it measured in the placeholder's `runs`, and the second writes
the first ceilings from the higher of the two, by the same headroom rules, into `budgets.json` (`e2e/placeholderBudget.mjs`, #552); a run
with any other problem prints `placeholder not set` and records nothing. On CI a placeholder fails.
**Programs after the warm-up (#536):** every level's ride (and every `pacing` run, the whole level) ends its summary line with
`programs after warm-up: +N [+2 at 12.3 s playing (wave:incoming, enemy:killed); …]`: shader programs compiled past the level's
warm-up count, each with the level time, phase and the bus events since the frame before (`programGrowth` on the hook, `shaders`
in `results.json`). Every one is a shader `ShaderWarmup` missed, a freeze on a slow driver (Safari links on first draw). The
nightly's `slow` and `pacing` parts (and `--gate-programs`) fail a level with one (#539: `programGateProblem` in pure
`e2e/slowPass.mjs`, the problem names the moments); everywhere else, the PR shards among them, it is reported only (the
first-shot check in the `countdown` step does fail on one).
**Late level chunk (`--level-chunk-delay <ms>`, #464):** every page gets the level core's lazy chunk and its world's (`world-<biome>-*.js`, #862) that many ms late, the
slow sandbox where `quality` and `pickup` measured the composer alone (17 draw calls) before the level had loaded. Every step
that starts a level waits for `levelReady()`, so any step must pass with it (`--steps quality,pickup,pause --levels level1
--level-chunk-delay 8000`).
**Slow machine (`--cpu-throttle <rate>`, #536):** the ride step runs each level under CDP `Emulation.setCPUThrottlingRate`
(4 is a modest laptop) and adds `cpu 4x: longest frame X ms, frames of 100 ms or more: N` (`throttled` in `results.json`, from
`maxFrameMs` and `longFrames` on the hook: the ride's frames from the end of the level's warm-up, #541; combat, the shot and the
results then run unthrottled), and writes `throttle.json` (per level: `maxFrameMs`, `longFrames`, `programsAfterWarmup`, #539).
Software GL makes the absolute numbers slow; compare runs. The nightly's `slow` part is this at 4x on level1 and level3's ride +
results, so `prod-e2e-results-slow/throttle.json` is the trend, night by night, and it fails a level whose longest frame is over its
`budgets.json` `throttle` ceiling (#848, `throttleGateProblem` in `e2e/slowPass.mjs`: `level1 cpu 4x: longest frame 4700 ms, over its
4600 ms ceiling (budgets.json throttle.level1.maxFrameMs)`; also a level it rides with no ceiling, or a rate other than the section's
`rate`). Only that part is gated: `--cpu-throttle` anywhere else reports the numbers; reproduce a failure with `--nightly-part slow`.
The boss step runs whole under `--cpu-throttle` too (#2241).
**Slow runner (`--frame-ms <ms>`, #3069):** every page of any step draws no more than one frame every `ms`, its main thread busy for
most of it (`e2e/slowFrames.mjs`). A nightly runner at its worst is `--frame-ms 1000`: a red that passes at full speed is tried with
this first. A check must pass with it, so it waits on frames, on the level's own time or on an animation's clock, never on seconds.
Inside the page the HUD-call and sign checks wait with `__SC_UNTIL__` (`pageUntil.mjs`, #3127): it gives up after 15 s and 30 frames, both,
or after no frame for 40 s, and its error says how long the longest frame was, the time scale, the chain and the signs up.
The frames of 100 ms or more stay a trend with no ceiling: the settled stepper draws as many frames a step as the runner needs, and at
4x nearly all of them are over 100 ms, so the count follows how many frames were drawn (a faster runner can count more).

## Steps, shards and the time budget (`e2e/shards.mjs`, #353)

Every check above belongs to a named step: `title`, `programs`, `firstVisit` and `mobileFirstVisit` (above), `landing`, `levelSelect`, `daily`, `settings`, `mobile` (the phone
run's touch play: taps, aim assist, aspect, HUD, audio, up to the Pause tap) and `mobileMenus` (the rest of the phone run on
the same page: pause card, settings, boss bar, initials entry, results, share, music switches) (no level); `frenzy` (the
first level's FRENZY kill, leaderboard entry and frenzy-end rerun, inside its ride), `seed`, `quality`, `pause`
(hidden-pause + pause menu), `countdown`, `speed`, `chunkRetry` (the level core's chunk aborted once at startup: the page must reload, #888, and the reloaded page load the level; a tap on PLAY as it reloads must start the ride on the new page, `reloadTapCheck`, #3357; the page's own stale-build check is held until the failed page has fetched the chunk again, so a same-page re-fetch never passes for the reload, #2053; then `lateMotionCheck` runs start 0, 1 and 2 scheduler tasks into the title's fade: the title must give way to the HUD, #938), `loadStall` (`loadStall.mjs`, #2254, nightly: a world chunk whose request hangs must bring up the stalled board and Try again the ride, `load-stalled-*.png`; one that fails with the loading screen open must bring up the same board, before and after the session's automatic reload is spent, and Try again the ride, `load-failed-*.png` (#2990); hung audio chunks must not hold the ride; a WebGL context lost while loading and in play must show its board, the run paused, and Reload restart the ride, `graphics-lost-*.png`; no WebGL at startup, `graphics-none-*.png`) (on the run's first level); `ride` (every level: its intro tour pinned at four marks, #675, on the level held at its start (`timerStep` / `rideRate` 0), which the ride then goes on from: one mount; at each mark the camera must be on the tour and over the ground, at the landmark looking at it; the ride, the perf
gate, the enemy probe, combat, the level's end), on the ride's own page `tour` (before the ride: each tour mark also shot, `<id>-tour-{reveal,landmark,track,landing}.png`, and not blank, and the point closest to the scenery, `<id>-tour-closest.png`; nightly only, a capture costs ~15 s on a software renderer), `shot` (the frozen fresh shot and aim jump),
`results` (the results screen's reveal, stats, buttons, board) and `share` (its Share line, menu and score cards); and
`pacing` (every level, a whole run on its own page) and `wave`, `weather`, `bloom`, `boss`, `pickup`, `split`, `audio`, `night` (only on the levels in `e2e/shards.mjs` `STEP_LEVELS`, where each
check takes its level from; `boss`'s are `e2e/bossChecks.mjs`'s). A step that runs on another's page needs it in the same run (`tour` needs `ride`, `share` and `frenzy` need `ride` and
`results`, `mobileMenus` needs `mobile`). `--steps ride,boss --levels level2` runs just those. Without `--steps` every
desktop step runs, plus `mobileFirstVisit`, `mobile` and `mobileMenus` with `--mobile`; `--skip-desktop` leaves `title`, plus the phone run with `--mobile`.

**Two depths (#372).** The PR smoke is rendering and integration: CI runs the shards in `SHARDS`, one `smoke (<name>)`
job each (`ci.yml` matrix): `ui` (title, landing, ending), `menus` (levelSelect, settings), `level1` (firstVisit, ride, shot, results), `level1-steps`
(quality, speed, chunkRetry), `level2`…`level5` (ride; `level2` also mobileFirstVisit, `level3` programs) and `mobile`. The **deep** checks, everything else (`nightlyOnly()` in
`shards.mjs`: fair, daily, race, dare, passGun, together, book, frenzy, seed, pause, countdown, loadStall, loadingTargets, tour, falls (#2196), wave, weather, bloom, boss, pickup, split, dark, audio, night, share, pacing, `mobileMenus`, and shot / results
on levels 2–5), run in the full smoke, which the nightly production run makes (`prod-smoke.yml`, below): they are either
game logic a unit test covers next to its pure module (the table below), or a browser check too slow for every PR. A red
nightly opens the `agent:prod-broken` P1 issue the Maintainer takes first. To reproduce one, run its step:
`node e2e/smoke.mjs --steps ride,results,frenzy --levels level1`, `--steps boss --levels level2`, `--mobile --skip-desktop`.
`node e2e/smoke.mjs --shard <name>` runs one PR shard exactly as CI does. `shards.test.ts` checks that the shards run part
of the full run, each step once, that they and `nightlyOnly()` together make all of it, that every registry level is
ridden on the PR, that the nightly job runs the full smoke, and that the shards, the `ci.yml` matrix and `budgets.json`
`smokeSeconds` list the same names.

| Nightly-only step | Logic a unit test covers | Browser-only part (nightly) |
|---|---|---|
| `daily` | `levels/daily.test.ts` (key, seed, level, streak), `useGameStore.test.ts` "daily runs" (date seed, Replay keeps it, saves apart from the campaign) | the Daily card flow and results badge |
| `bossRush` | `levels/bossRush.test.ts` (stages, unlock, best time), `useGameStore.test.ts` "boss rush" (stage chain, restart, saves), `ridePhysics.test.ts` (`rideStartingAt`) | the ticket, a stage change, the rush's results |
| `calledRule` | `dailyRules.test.ts` (every rule on every level it takes, saves), `resultsStats.test.ts` `runWrites`, `ruleSwitch.test.ts` | the Rule switch by pad, mouse and keys, the rule's sign, the results, the save left alone, a click's aim on the Mirror Ride |
| `race` | `combat/scorePace.test.ts` (the record, the comparison, the moment's two a ride, bad saves, a Night Ride) | the line under the score second by second, reduced motion, the results' line, the timeline kept |
| `passGun` | `levels/passGun.test.ts` (names and their boxes' arrows, order, standings, ties, what is said), `useGameStore.test.ts` "pass the gun" (one seed, world and look, the save the same) | the way in, the setup board, card and results board at three sizes, by mouse, keyboard and gamepad; Again; a reload mid-round |
| `book` | `levels/spotted.test.ts` (what each world hides, the count, the results' line), `ui/screens/spottersBook.test.ts` (every find named, hinted at and drawn), `useGameStore.test.ts` "the spotter's book" (saved at the shot; a guest, a rule, the Daily and a passed gun save nothing) | the way in and out by keyboard and touch, a real sight shot, saved and drawn, the book at three sizes |
| `fair` | `canvas/fairCalendar.test.ts` (each dressing's first and last minute, the year's turn, time zones, line lengths) | the fireworks over the title, PLAY from it, reduced motion, the player's clock |
| `dare` | `levels/dare.test.ts` (the link written and read, broken links, a daily's day), `useGameStore.test.ts` "a shared link's dare" (seed, saves, Replay, dropped), `resultsStats.test.ts` `dareLine` | the title, HUD and results by keyboard and mouse, the save left alone |
| `grandTour` | `levels/grandTour.test.ts` (stages, unlock, best score), `useGameStore.test.ts` "grand tour" (stage chain, carried score, restart, saves) | the ticket, a stage change, the last world's boss, the tour's results |
| `frenzy` | `comboTiers.test.ts`, `comboRuntime.test.ts` (5×, slow-mo, `endFrenzy` → 1), `fireworks.test.ts`, `leaderboard.test.ts`, `initialsEntry.test.ts`, `onlineLeaderboard.test.ts`, `api/_lib/handler.test.ts` | the FRENZY flash and firework on screen, initials typed into the board |
| `seed` | `formations.test.ts`, `tracksideWave.test.ts` (deterministic per seed, differs between seeds), `utils/rng.test.ts` | the same digest after a reload |
| `pause` | `waveSchedule.test.ts` (#152, #198), `useGameStore.test.ts` "pause and resume", "combo" (ignores the wall clock), `pauseMenu.test.ts` | tab hide / blur, the pause card |
| `countdown` | `startPhase.test.ts`, `loadProgress.test.ts`, `introCamera.test.ts`, `useGameStore.test.ts` "startRun", `programReadiness.test.ts`, `startupMarks.test.ts` | the loading screen, the intro's length and skip, Ready / Set / GO, no new shader on the first shot |
| `loadStall` | `loadWatchdog.test.ts` (slow but moving, each stage's limit, a background tab), `loadProgress.test.ts` (what counts as moving), `giveUpRun.test.ts` (a failed chunk keeps the loading screen) | the stalled, failed and lost-graphics boards, Try again and Reload reaching the ride |
| `loadingTargets` | `shootingRow.test.ts` (the target under a press), `pointerInput.test.ts` (a press from a screen that has gone) | the row tips to a mouse, a finger and a late press, holds still under reduced motion and stands up again once all are down, fits three screens, and a press held into the ride skips and fires nothing |
| `wave` | `waveSchedule.test.ts` (tell 1 s early, on time, no replay after a pause), `formations.test.ts` (the V) | the V of crows on screen |
| `weather` | `weatherPulse.test.ts` (the fog back to the biome's own, the levels' pulses) | the pulse on screen, the enemies in it |
| `bloom` | `bloom.test.ts` (the growth over ride distance, the nave clear of the ride, the jump and the Guardian's clearing) | the nave grown over the helix, nothing grown before the east door |
| `falls` | `sluice.test.ts` (the gate's window, the sheet drying from the lip, the masks going live, the gate and shrine placed on level 8's ride) | the sheet running and then dry on screen, the masks awake behind it (#2196: off the level8 PR shard for time) |
| `boss` | `bossModel.test.ts`, `krakenMotion.test.ts`, `scorpionMotion.test.ts` (the `turntable` workflow draws every boss on PRs touching `src/entities/`) | the full fights |
| `pickup` | `weaponTypes.test.ts`, `pickupPlacement.test.ts`, `useGameStore.test.ts` (a run starts with the blaster) | the shot pickup, fan and badge |
| `split` | `balloonSplit.test.ts` (the loose balloons' count, flight and escape, the bunch bonus, level 1's maxScore) | a balloon animal popped in a page, its loose balloons on screen |
| `audio` | `src/audio/scrim/*.test.ts` (layers, scheduler, score), `arcade.test.ts`, `AudioEngine.test.ts` | the score engine and arcade SFX in a page |
| `pacing` | `pacingMetric.test.ts` (share, longest gap, the GO grace and boss tell left out, the budget lines, the challenge measures and their gate; `flicker.test.ts`, the flicker ceiling) | the whole run of every level, sampled |
| `share` | `share.test.ts`, `scoreCard.test.ts`, `popoverPlacement.test.ts` | the menu, clipboard, download |
| `mobileMenus` | `pauseMenu.test.ts`, `initialsEntry.test.ts`, `share.test.ts` | phone layouts of the menus |

Each results entry records its wall time (`seconds`). A `--shard` run ends with a `time` line and entry (`level3 shard
took 4.2 min, budget 7.0`) and a GitHub annotation of the same text (pure rules in `shardTime.mjs`). A shard's
allowance is its `smokeSeconds` budget, scaled up on a slow runner (#394): CI runners differ ~2x in speed and a level
shard's time follows how fast its ride rendered, so the budget is multiplied by the ride's wall ms per frame
(`rideMsPerFrame` in its results entry) over a normal runner's ride of that level (`budgets.json`
`smokeRideMsPerFrame`, #1148: level 6's hall renders at ~2x level 1's cost on every runner, so one figure for all read
the level as the runner), capped at 2x; a shard on a normal-speed runner keeps its plain budget. A shard with no ride
(`ui`, `menus`, `mobile`, `level1-steps`) is scaled the same way by the runner probe (`runnerProbe.mjs`, #1804): a fixed
WebGL shader drawn 24 times in the run's browser after its steps, its median ms per frame (`msPerFrame`, `source: 'probe'`)
over a normal runner's, which is level 1's `smokeRideMsPerFrame` times the probe-to-ride ratio measured on one machine
(`PROBE_PER_LEVEL1_RIDE`, 87 ms today). On CI the runner is also read from how long it took to build the commit
(ci.yml times `npm run build` into `SC_BUILD_SECONDS`; over `NORMAL_BUILD_SECONDS`, 33 s, the lower quartile of 191 CI
builds; `buildSeconds` / `build` in the entry), and the slower of render and build counts (#1935: the probe never read a
slow runner on CI, and the slow runners' rides ran ~1.66x slower while their shards took ~2x). A shard's wall time grows
faster than the runner's slowness, so the budget scales by that slowness to the power `WALL_PER_RUNNER` (1.5), still
capped at 2x (`slowness` in the entry): `… a slow runner (ride 1493 ms/frame, 1.7x a normal 900; build 49 s, 1.5x a
normal 33: 2.0x the time) allows 7.0`. Over the budget is a **warning**, not a
failure (#487: shared runners swing ±60%, and runs failed by seconds with every check green): a warning annotation and
the time entry's `level: 'warning'` in `results.json` (`… budget 3.0: over, within what a slow runner (ride 525 ms/frame,
1.8x a normal 300: 2.0x the time) allows 6.0`, or `… budget 2.0: over, fails past 3.0`). On CI (`CI` set) a shard fails only past 1.5x its
allowance (`FAIL_FACTOR`, `failsAt` in the entry); a slow creep under that is the watchdog's `creep:` finding. One still
running at 3.45x its budget writes `results.json` with what ran and exits (`still running after …: stopped`), inside
the job's timeout; locally it only warns, since a 2-core session is slower than a CI runner. Budgets, the normal
rides' ms per frame, the 2x cap and the 1.5x fail line: only the Director changes them.

CI's required `verify` check is a gate job that needs `changes`, `unit + build`, `lighthouse` and every shard, and passes only if
all of them passed or were skipped by the plan. GitHub creates its check run only when those end, so `scripts/automerge.cjs` and
`scripts/studio-status.cjs` read the running jobs before it as "verify waiting".

Only what a PR can break runs (#371). The first job, `changes`, plans the run from the PR's files with pure
`scripts/ciPlan.cjs` (its rules, unit-tested in `ciPlan.test.ts`): a docs-only PR (the watchdog's `isDocsOnly` in
`scripts/studioHealthRules.cjs`: `docs/` but `docs/audio/`, `.claude/agents|commands/`, any `*.md`) skips `lighthouse` and
every `smoke (<shard>)`, and `unit + build` too unless it touched `scripts/`; `verify` still runs and passes in a minute or two.
A PR whose game changes all sit in levels' biome folders (`src/levels/environments/biomes/<biome>/`, beside docs, tests
and `budgets.json`) runs `smoke (ui)` and those levels' shards (`smokeShards`, 4 Dec: a game PR started ~27 jobs whose 3–6
minutes of work waited ~2.5 h for a runner); anything shared runs every shard, as do main and the nightly. Pacing plays its
levels in jobs of at most ~15 fast-runner minutes (`pacingGroups`, from each level's measured time: #1739), each level in turn. Any other PR runs the full gate. `portal` (the portal build smoked under `/nested/path/`) runs only on a PR touching
`vite.config.ts`, `index.html`, `public/`, `scripts/portal/`, `package*.json` or `ci.yml`, on a hand-started run, and in the
nightly run on `main` (`schedule`, the full gate plus `portal`, its own concurrency group). Merges to `main` run the full gate
without `portal`; a merge doesn't cancel main's run in progress, it waits behind it, and a newer merge takes its place.
`offline (service worker)` (#1004) is the one PR job that registers the service worker (the smoke loads `?e2e=1`,
Lighthouse runs on `vite preview`): `node e2e/prod-check.mjs --checks assets,routes,offline` on the job's own `dist/` ("Production"
below; ~1 min, artifact `e2e-results-offline`). `verify` requires it where it is planned: a PR touching `src/sw/`,
`scripts/swPrecache.mjs`, `src/app/serviceWorker.ts`, `vite.config.ts`, `vercel.json`, `e2e/prod-check.mjs` or `ci.yml` (`SW_INPUT`,
tests excluded), a hand-started run and the nightly; reproduce it locally with the same command after `npm run build`.

## Production (`.github/workflows/prod-smoke.yml`, #352)

Two suites watch https://scoaster.com, each under GNU `timeout` (exit 124 = it hit its cap):

- **Deploy health check** after every production deploy (`deployment_status`, 8 min cap, ~3 min): `npm run prod-check -- --url <site>`
  (`e2e/prod-check.mjs`). CI's `verify` (the PR depth: every smoke shard) already passed on the deployed commit, and the full smoke runs nightly below; this asks whether the deploy
  arrived intact. It needs a local build of that commit (CI: `VERCEL=1 npx vite build`) for the list of files to expect.
  `assets`: every file of `dist/` outside `assets/` at its path, and every hashed chunk under its deployed name (matched by
  name without the hash; the deployed names come from crawling the deployed page, stylesheet and chunks, so the lazy
  scrim / arcade chunks are found through the entry chunk's dep map), each 200 with its content type and the headers
  `vercel.json` sets (`scripts/vercelRoutes.mjs`: hashed `assets/` a year `immutable`, nothing else cached a day or more);
  `routes`: `/go/prod-check` is the game page, an unknown path a real 404 with `404.html`, `GET /api/leaderboard?level=level1` the CDN-cached top 10 (on a 200 it GETs again 3 s later and wants `x-vercel-cache: HIT` / `STALE`, since Vercel's CDN strips `s-maxage` from what clients see, #397) or, while the board is unavailable (no env vars, a paused project; always when serving dist/ locally), a bare uncached 503, never a 500, a 404 or a leak; `title`: boots with no page error
  or failed same-origin request, the 3D scene not blank (`prod-title.png`); `level`: level1 rides, a real click fires,
  `killNearest(3)` reaches `enemy:killed` (`prod-level.png`); `phone`: iPhone 13 portrait, tap PLAY, which starts level1 on a fresh save (#329; `--level` other than level1: tap WORLDS, then its card),
  3 taps at enemies fire, a kill (`prod-phone.png`); `offline` (#999): `?e2e=1&sw=1` until the service worker controls the page and opening the level select has saved every world's picture (#2264),
  then the network off (and proven off: `robots.txt` fails), reload: the title (`prod-offline-title.png`), the level select with a picture on its open card (`prod-offline-worlds.png`) and level1's ride with an enemy on screen
  (`prod-offline-ride.png`), no failed request but `/api/*`; `assets` also fetches every file `/sw.js` precaches. Rules in pure `scripts/prodCheckRules.mjs`. Writes `prod-check.json`
  (`checks`, `running`, `finished`) after every check, so a run stopped at its cap still says where it was. Without
  `--url` it serves `--dist` (default `dist/`) on localhost the way `vercel.json` says Vercel would, for local runs.
  `--checks <id,…>` runs only those (an unknown id exits 2; no browser starts for `assets,routes` alone): CI's `offline` job above.
  Back-to-back deploys: the job's concurrency group cancels the older run, which reports nothing.
- **Nightly full smoke** (06:00 UTC): every step on every level, so it is also where the deep checks the PR shards leave
  out run (#372, "Two depths" above). One run outgrew its 60 min cap once level 6 joined every deep step (#570), so it runs
  as fourteen parallel jobs (plus `slow` and the three `phone` parts), each under its own 60 min cap: `node e2e/smoke.mjs --nightly-part <name> --url <site> --seconds 10`.
  `e2e/shards.mjs` `NIGHTLY_PARTS` lists each part's steps and levels: `main` level 1's ride and the first-level steps, `screens` the title, menus and phone steps,
  `modes` the daily, Boss Rush, Grand Tour and the other modes with level 2's ride, the `rides` parts the other rides, `deep`, `bosses-late` and `deep-late` the deep checks, the `pacing` parts the whole runs.
  A part takes up to 1.9× longer on one night's runner than on another's, so each is held to 40 minutes with every step at its slowest of five nights
  (#1046, #1203, #1693, #3171): `shards.test.ts` has those seconds and fails a part over it, and holds the parts to the full run, the workflow's matrix and its combine list.
  Each step prints a `step <id> ok|failed <s>s (<s>s in)` line as it ends (a ride `step ride <level>`) and rewrites `results.json`, so a part stopped at its cap still says where its time went and what had failed.
  `slow` (#539) is an `extra` part outside that count: level1 and level3's ride + results again under `--cpu-throttle 4`
  (the part sets it), writing `throttle.json`. `slow` and the `pacing` parts set `gatePrograms`: a shader compiled after the warm-up fails the level.
  `phone`, `phone-mid` and `phone-late` (#2288, also `extra`) play every level's whole run again at 390x844 and end their log with a table: nothing
  shootable, longest gap, killed, central boss windows and chain losses per level (`rideFigures.mjs` `figuresTable`; whole in `pacing.json`). They hold no
  ceiling, and the verdict leaves them out, so a broken one only warns. Locally: `node e2e/smoke.mjs --steps pacing --levels <id> --phone`.
  Compare a phone figure only with another nightly's: these runs sample every 0.5 s and the review every 0.1 s, and on 22 Dec level 1 read 23% with nothing
  shootable here, 35% in the review (level 9: 7%, 19%).
  The parts check out **the commit production serves** (the `prod-ref` job, `scripts/deployedRef.cjs`: the newest `Production`
  deployment whose newest status is `success`; main's head if none is found), not main's head: production deploys once a day,
  so main's newer checks would otherwise run against an older build and fail on what it never had (#1074). A fix to a check
  therefore reaches the nightly with the next deploy.
  Each part's artifact is `prod-e2e-results-<part>` (its screenshots, `results.json` and `exit-code`); the `nightly` job folds
  them into one verdict with `scripts/nightlyParts.cjs` (a part that hit its cap or left nothing shows as a failed `part <name>`).
  A part that nears its cap splits again the same way. A step that throws (a dropped connection to production, a page
  that crashed) fails as that step, `threw: <message>` under its own id and level (after whatever it had pushed to the `problems` list `runStep` hands it, #2645; `dare` uses it), and the run goes on to the next step
  with the contexts it opened closed (`e2e/runStep.mjs`, #707: one `ERR_CONNECTION_RESET` in `daily` used to cost the
  `main` part every step after it). An exception outside a step (the title's page, a level's ride) still escapes the run,
  which writes `results.json` with what finished, plus a failed `crash` check naming it. Opening a page (the smoke's
  `newPage`, the deploy check's `openPage`) goes through `e2e/gotoPage.mjs` (#1483): a navigation whose connection
  dropped before any response (`ERR_CONNECTION_RESET`, `_CLOSED`, `_ABORTED`, `ERR_EMPTY_RESPONSE`, `ERR_NETWORK_CHANGED`)
  is tried again, at most 3 times in all and logged; any other error, or a third drop, fails as before.
  **Production redeploys mid-run** (#822): `deploy.yml` can deploy main at any time (the daily deploy, Deploy now), and Vercel's atomic deploy removes
  the old build's hashed chunks, so a part can fail on a lazy chunk that no longer exists (`Failed to fetch dynamically
  imported module`). With `--url`, the smoke fingerprints the deployed build at the start (`index.html`'s entry script and
  modulepreloads, `e2e/buildFingerprint.mjs`, printed as `build under test: …`) and again when the run fails or throws.
  When it changed, the failed checks are marked `inconclusive`, a failed `build` check says
  `production redeployed mid-run (index-AAA.js → index-BBB.js): no single build tested`, and the part exits 3. Such a part
  is neither red nor green: if no other part is red, the verdict is inconclusive (exit 3), the `nightly` job stays green
  with a warning, and `prod-alert.cjs` neither opens nor closes the issue; the next nightly tests the new build. A
  failure on an unchanged (or unreadable) fingerprint stays red exactly as before. It is not re-run in the same job: a
  part takes up to 40 min of its 60 min cap.

`scripts/prod-alert.cjs` reports both: one `agent:prod-broken` issue per suite (marked `<!-- prod-smoke:<suite> -->`),
opened on a green → red transition with the failed checks (or "timed out after N min, no check failed"), closed with a comment
by the next green run of that suite. While it stays open a red deploy check is silent, and a red nightly edits its one "Latest red run" comment there: that run's failed checks, any part
stopped at its cap and the run's link (#3171). An inconclusive nightly (above) does none of it. CI's red-`main` issue is separate. Manual runs:
Actions → Production smoke → `suite` (deploy / nightly), `dry_run` to open or close nothing.


## Test hook (`?e2e=1` → `window.__SC_TEST__`)

Where the hook's code lives (#1621): each mechanic's members are a module in `src/testing/hooks/` that declares them on
`SCTestApi` (`declare module '../e2eHook'`), builds them with `defineHook` (`install`, plus `frame` for per-frame work) and
has one line in `hooks/index.ts`. `e2eHook.tsx` only assembles the modules and runs `<E2EFrameProbe>`, and fails to compile
while a declared member has no module; `hooks/shared.ts` holds what several modules read (the probe's camera and renderer,
the model player's state, the target tests). A new mechanic adds a module and that one line, never an edit to a shared block.

Test hook: load the game with `?e2e=1` and use `window.__SC_TEST__` (`src/testing/e2eHook.tsx`, a lazy chunk players never load: `main.tsx` imports and installs it before React mounts, so it is there once the page boots; game modules write the counters it reads into `e2eState.ts`, #1113)
(`holdDraws` (true: frames run and count but draw nothing, for a step that reads only the page or the game's state; `drawnShot` in `steps/menus.mjs` takes a screenshot under it), `levels()` (each with its `maxScore`, `starThresholds`, `nextLevel`, `unlocked` now and `weather`: kind, wave time `at`, `seconds`, or null), `startLevel(id, seed?)` (synchronous; under `?e2e=1` the run is `playing` at once, before its lazy scene may have loaded), `levelReady()` (the current level's scene has loaded, mounted and warmed up: a step that measures a level waits for it first, #464), `primeCombo(n)` (live chain of n kills, last one now), `setPhase(phase)`, `setSavedScores(scores)`, `setLeaderboards(boards, lastInitials?)` / `leaderboards()` (local top 10s), `onlineBoard(endpoint | null)` (the results screen's online board on that endpoint, for a stubbed API; null is off, as every `?e2e=1` page starts), `daily()` (today's UTC key, seed, level; the run's mode, saved daily bests, streak), `shareText()` (what the results Share button sends for the current level + score), `scoreCard(size)` (the results share image for the current run, `feed` or `story`: pixel size, PNG data URL, file name), `spawnDigest()` → hash of the run's spawn positions (formation members: their seeded slots), `waveEvents` (every `wave:incoming` / `wave:announce` with its time, level time, due wave and the wave tick before it), `nextWave()` → level time now + when the next wave is due + the last wave tick, `waveTellSeconds`, `timerStep` (seconds of level time + game clock per frame; null is the frame time), `timerStepMax` (a cap on that per frame: slower frames count as this much; null is none), `rideRate` (seconds of ride per second of level time; null rides the frame time), `titleTime` (seconds since the title appeared, held: the title camera stays at that pose; null runs it; `npm run og -- --poster` renders the posters with it), `titleAttractIdleMs` (idle ms before the title's attract mode, #419; null, as every `?e2e=1` page starts, never enters it; `npm run clip -- --title --attract` sets 0), `holdLevelTime` (true holds the level timer, so no time runs out and no wave or boss comes due, while the game clock, enemies, effects and combo keep running), `frames`, `drawCalls`, `triangles`, `avgFrameMs`, `maxFrameMs` (longest frame since a test set it to 0), `longFrames` (frames of 100 ms or more, telemetry's `LONG_FRAME_MS`, since a test set it to 0), `programs()` (compiled shader programs), `programGrowth` (frames that compiled programs past the level's warm-up: level time, phase, added, total, events; cleared when a warm-up starts), `cameraPose()` (position + view direction), `pointCentreColour(name)` (the linear RGBA a scene `Points`' first point blends to over opaque grey with its centre exactly on a pixel centre, in a 1×1 float target),
`errors`, `phase()`, `enemies()` → on-screen enemies with projected px, `stats()` → score/kills/combo/multiplier/timeScale/frenzy/timeRemaining/phase/liveEnemies/
onScreenEnemies/onScreenBystanders/levelBystanders/bystandersHit/climbersSaved/whippers/shotsFired/hits/bestCombo/runSeed/currentLevel, `autoFire(on)`, `autoFireLog` (since it was turned on: frames it was `due` a shot, those with an enemy on screen (`sighted`), those it `fired`), `bridge()` (#1417, level 8's rope bridge: `{ cuts, cutAt, fell, escaped }`, the ropes cut (two let it go), the level second it let go or null, its riders cut loose and gone off the near end; null off level 8; the ride review prints `rope bridge:`, and level 8's `pacing` step fails a run that never cut it or cut it with no rider aboard, `pacing.json` `bridge`), `striker()` / `strikePad()` / `shootShell()` (#1368, level 1's High Striker: the puck's notches, when it rang, the shells launched / shot / burst / fizzled and the pad and shells on screen, null off level 1's day ride; `strikePad()` hits the pad once through processHit (a hit while the mallet swings is lost), false when the pad isn't up; `shootShell()` hits a shell in flight; the ride review strikes it at `--hits` a second while the pad is in view (#2009) and prints `ring the bell:` with when the pad and shells were on screen and when it rang), `sight().wind` / `sight().windReads` (#1398: the gust blowing now, signed across the view, + right, 0 between gusts and off level 9; the player's "Read the Wind!" hits so far this page), `moorings()` / `slipMoorings()` (#1399, level 9's Slip the Moorings: lines cut, the level second the ship was released, crates falling now and shot, null off level 9; `slipMoorings()` hits every shackle through processHit, true once the ship is released; the ride review slips it as soon as the shackles are up and prints `slip the moorings:` with the release and when crates fell), `jellies()` (#1374, level 3's Charge the Jelly: the run's charging hits, jellies popped at full charge and jellies left charged that burst (`left`, #3070), and each live jelly's charge by id; `sight().chargedJellies` counts the shootable ones charged, the ride review's `charged` field per step, and `npm run review` prints a `charge the jelly:` line), `mammoth()` / `crackMammoth(hits)` (#1383, level 4's Mammoth in the Glacier: the block's hits, when it burst, whether the mammoth is running, the snowmen it flung, the block on screen and the mammoth in the view (`onScreen`), null off level 4; `crackMammoth(hits)` hits the block through processHit up to `hits` times, stopping when it bursts, and returns the hits landed (0 when it isn't up); a firing ride review puts 8 hits a second on it while it is on screen and prints `mammoth:`), `bigScreen()` / `shootFeedDrone()` (#1409, level 7's Big Screen on the hero tower: the hover drone carrying the feed (`droneId`, null between drones), `mode` (`live`, `static` after the feed's drone is shot, `card` where the quality has no bloom, e.g. low, which `npm run review` runs at), `inView`, and the feed `renders`, `cuts` and feed-drone `kills` since mount, null off level 7; `shootFeedDrone()` hits the drone on air through processHit, false when no drone carries the feed), `popBalloonAnimal()` / `looseBalloons()` (#1608, #1635, level 1's balloon animals: pops the nearest shootable one well inside the frame through processHit, returning its id or null; the latest popped one's loose balloons `of` it lets go, `out` (let go), `inView`, their NDC `at`, and game seconds `since` the pop), `hitGoldenTarget()` (#1304: hits the world's hidden golden target through processHit; false when it isn't out; it is a `kind: 'bonus'` target, so `killNearest`, `autoFire`, `enemies()`, `sight()`'s counts and the run tally leave it alone, `sight().goldenTarget` is its verdict and `npm run review` prints how long it is shootable), `sight().freeze` (#1381, Flash Freeze this run: `statues` left by kills, `shatters`, and `blocked`, the player mode's hits that ice took; all 0 off level 4; `npm run review` prints a `flash freeze:` line), `belayHunting` (#1391: a settable flag, false stops pests going for climbers; the ride step sets it, as nobody shoots there and a hunted climber would be whipped off its wall before the bystander check),  `shootBystander()` (the nearest live
then resolves hits via `processHit`, the bullet pool's own path, hitting each victim until it is gone: up to `FULL_CHARGE` hits for a charging jelly), `enemyScreenPoints(n)`,
`fireShot(x, y)` (one real shot through NDC), `bullets()` → count in flight (`drawn`, landed misses too), largest screen radius now / since load, newest bullet's
screen point, `bulletStep` (seconds per frame for every live bullet; 0 freezes them), `bulletsHitOnly` (a collision-target id prefix: bullets hit only targets whose id starts with it; null is normal play), `endLevel()`, `setTimeScale(s)` (an override over the slow-mo envelopes; 1 clears it), `endSlowMo()` (ends a Frenzy or last-kill slow-mo that held feedback or frozen time keeps up), `gpuMemory()` (`renderer.info.memory` textures / geometries), `rideTo` (set a track fraction 0–1 to jump the coaster there), `rideProgress` (its track fraction on the last frame), `rideClock` (game seconds the camera has ridden, 0 before GO and while paused: hold a ride point by it, not by wall time, #1985), `rideBeats()` (the level's v2 ride beats: track fraction and second), `mirrors()` (the Hall of Mirrors, #1369: `panels`, `shattered`, `reflections` drawn on the last frame), `shootReflection()` (hits the first mounted reflection, a `decoy` target; false when none shows), `scenery()` (#2688, the world's scenery that answers a shot: how the rider sees each piece (`verdict`, as `sight()` judges it), where on screen in NDC, how far off, and the level second it was hit, -1 while it waits), `rideFastest` (on a v2 ride, the track fraction 1.5 s before its top speed; null otherwise), `rideSpeed` (set 0–1 to put the coaster at that speed; ignored on a `ride: v2` level, which follows its solved plan, #696), `sceneStats()`, `combat` fire/hit/kill event counters,
`cameraTranslation` {current, max} = translation off the track pose (must be 0), `cameraTrauma`
{current, max} in degrees, `cameraWeight` → bank / pitch / speed + drop FOV kick now and max (degrees), smoothed speed 0–1, wind-streak opacity, `peak` (the fastest frame's speed, streaks and roll since the smoke last reset it), the caps the smoke checks (`caps`, from the source constants), `weapon` → the gun's on-screen box, pivot, muzzle tip + last shot point, `holdFeedback`,
`view()` → camera vs canvas aspect + FOV, drawing-buffer size + dpr, `setStandOutTargets(on)` (the setting, #2770), `graphics()` → quality setting, its preset, adaptive steps, reduced motion, `audio()` → unlocked?, the audio clock `now` and when the run last went into `playing` (`playingSince`), score engine chunk loaded? (`engineLoaded`; the title step fails it before the first key press), long-lived SFX node count, arcade voice pool (`sfxVoices`: budget / live / peak / stolen / rejected, and `ui`: countdown and UI blips played on their own voices past the pause gate), music ducked? (the slow-mo low-pass), the pause mix on? (`pauseMix`: music down and low-passed, SFX silent), sounds dropped by a caught audio error, `music` (live music buses with their gain + the last few fade ramps), `scrim` (score engine: current score, tracks with the score each plays (a `?theme=` option or its own), paused + song position + `layered` / `intensity`, the asked-for `targetIntensity`, long-lived nodes, timer running),
`audioBurst(shots, kills)` → rapid SFX in one JS turn while the audio clock ticks (every gun, kills spaced 35 ms apart on the audio clock; returns `killsPlayed`, the kills that reached the engine), `renderAudio(req, seed?)` → an offline render as base64 PCM (title screen, before audio unlocks; `npm run audio:render`; kinds music / sfxSheet / mix (`stem: 'music'`: without SFX), and `score` for one score through the port alone), `triggerHeld()` → pointer trigger down?, `aimPoint()` → the shared aim point `{x, y}` (CSS px; the mouse or the gamepad's cursor), `shootablePoints(n)` → up to `n` enemies `sight()` counts shootable, nearest first, as `{id, x, y, hitPx}` (CSS px; `hitPx` is the hit radius there),
`shaderWarmup` {levelId, done, ms, programs} for the current level, `initTimings()` (ms from navigation to each startup phase, the first time: `core/startupMarks.ts`), `summonBoss()` (the level's boss now instead of at its level time, after one frame of its tell),
`boss()` → stage / hp fraction / exposed weak points on screen (with hp) / the hull's on-screen box / live projectiles on screen / its tell's bus event, `bossHit(n)` (n hits on exposed
weak points through `processHit`), `breakTrackAt(t)` (breaks the breakable span (#1498) under lap fraction `t` as a rock
landing there does; whether one broke), `projectileHit()` (one hit on each live boss projectile, `boss-projectile:` targets), `bossEvents` spawn/hit/defeated counters, `fireworks()` → mounted?, launches / bursts, live rockets / bursts and the newest burst on screen, `misses()` → the puffs of shots that missed (#2647), the newest one's screen point and distance, `deaths()` → death effects spawned / live, pool meshes disposed since the page loaded, the newest one's style and origin on screen (an enemy type, `goldenBalloon`, `bossPart`, `frost`: a kill's frost puff on a Flash Freeze level, `iceShatter`, … or `custom`) and `killStyle`, the newest enemy kill's own (an ambient burst never overwrites it; the smoke fails a kill whose effect is `bossPart` or `custom`), `particles()` → the biome particle field: mounted?, points, boost-only points, boost strength now, `grid()` → level 7's Grid Down (#1406): null unless it is mounted, otherwise `{ litShare, dusk, flash, relit }` (the share of the city's blocks lit, how far the run's light has gone dark, the arc's flash, whether the boss has fallen and the power is coming back), `weaponState()` → active gun, pickup id + remaining fraction, `pickups()` → the level's weapon pickups: id, track fraction, collected?, screen point). See `src/testing/e2eHook.tsx`. Extend it when you need new test
weak points through `processHit`), `hideGun()` (the gun out of the picture until a reload, for `npm run stills`), `pickUp(id)` (hands over a pickup's gun, a world's own too), `projectileHit()` (one hit on each live boss projectile, `boss-projectile:` targets), `bossEvents` spawn/hit/defeated counters, `fireworks()` → mounted?, launches / bursts, live rockets / bursts and the newest burst on screen, `misses()` → the puffs of shots that missed (#2647), the newest one's screen point and distance, `deaths()` → death effects spawned / live, pool meshes disposed since the page loaded, the newest one's style and origin on screen (an enemy type, `goldenBalloon`, `bossPart`, `frost`: a kill's frost puff on a Flash Freeze level, `iceShatter`, … or `custom`) and `killStyle`, the newest enemy kill's own (an ambient burst never overwrites it; the smoke fails a kill whose effect is `bossPart` or `custom`), `particles()` → the biome particle field: mounted?, points, boost-only points, boost strength now, `grid()` → level 7's Grid Down (#1406): null unless it is mounted, otherwise `{ litShare, dusk, flash, relit, districts }` (the share of the city's blocks lit, how far the run's light has gone dark, the arc's flash, whether the boss has fallen and the power is coming back, how many districts the hits on the Helicopter's hub have relit, #1408), `weaponState()` → active gun, pickup id + remaining fraction, `pickups()` → the level's weapon pickups: id, track fraction, collected?, screen point). See `src/testing/e2eHook.tsx`. Extend it when you need new test
surfaces. Bullets travel per *second* with a swept hit test (`combat/projectiles/bulletMotion.hot.ts`) along the camera ray;
they are *drawn* from the gun's muzzle into that ray, capped to 1.5% of the canvas height on screen (`bulletVisual.ts`),
but enemies and the camera still move a lot during one ~1 fps headless frame, so
autofire only sometimes lands hits — `killNearest` is what guarantees kills.
The coaster camera sets its own aspect/FOV from the canvas size (`track/cameraFov.hot.ts`:
portrait screens get a wider vertical FOV, plus a few degrees with speed and on steep drops) and has rotation-only
weight (`track/cameraRig.hot.ts`: look-ahead into curves, bank into turns, pitch with speed changes;
bank, pitch and the FOV kick scale with the Screen-shake setting, and the smoke fails past their caps).
Above ~70% of top speed, camera-space wind streaks fade in (`track/WindStreaks.tsx`, numbers in `windStreaks.ts`;
one draw call, hidden when slow, also scaled by Screen shake); touch shots get aim assist (`combat/aimAssist.ts`).
`npm run clip` drives the same hook in virtual time (`scripts/clip.mjs`: Playwright's fake clock plus a page
`requestAnimationFrame` that runs only when the script asks), so each captured frame is exactly 1/30 s of
game time for R3F, timers and the results count-up (not the UI's Web Animations fades) however slowly software GL draws it; no game code is involved.
A portrait `--size` (e.g. `720x1280`) emulates touch, so the clip shows the phone layout; `--ride-only` plays the title
and level select uncaptured, so the clip opens on the ride; `--direct` skips them (`startLevel` at boot) and `--quality <preset>`
loads the page with `?quality=`, for a quick review clip of one stretch (#622). While the level loads the clock runs (its lazy chunk
and the shader warm-up's program poll are timers) under `timerStep = 0` and `rideRate = 0`, so the ride still starts at `--from`
with the full timer.
