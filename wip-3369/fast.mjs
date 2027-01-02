#!/usr/bin/env node
/**
 * Ride review (#925): one whole run of a level the way a player sees it, so an agent can judge a ride without playing it.
 *
 *   npm run build && npm run review -- --level level6        (cloud sessions: export SC_CHROME first; ~3 min for level 6)
 *
 * Renders the run in virtual time (`virtualTime.mjs`, like `npm run clip`), playing it as the pacing gate does
 * (`PLAYER_HITS_PER_SECOND` on what the rider can shoot), and every step
 * reads what the rider can actually shoot (`__SC_TEST__.sight()`: in view, big enough, not behind the world) and whether the
 * boss is framed. Writes to e2e-results/review/<level>/ (`<level>-phone/` with
 * `--phone`, `<level>-phone-side/` with `--phone-side`, `<level>-phone-browser/` and `<level>-phone-browser-side/` with those flags, `<level>-tablet/` with `--tablet`, `<level>-<size>/` at any other `--size`; `<level>-night…/` with `--night`; `<level>…-seed42/` on any `--seed` but 1337, #3153):
 *   - `review.json`: the timeline (a row per step: level time, track, shootable (and `byType`, and `px`: each one's drawn size on screen by type, #2141) / occluded / tiny, boss, `golden`: the hidden golden target's verdict, #1304; `barker`: the call paying and its shootable balloons, #1367; `striker`: Ring the Bell's pad and shells on screen, the puck's notches and when it rang, #1368, #2009; `screen`: level 7's Big Screen in view, its mode, feed pictures and cuts, #1520 (never in view 23-29 s fails the review); `charged`: the shootable jellyfish charged, #1374; `moorings`: Slip the Moorings' release, crates falling and shot, #1399; `saved` / `whippers`: belay duty's running counts, #1391; `mammoth`: the Mammoth in the Glacier's block, burst and flings, #1383; `sluice`: Shut the falls' glyph and masks on screen, #1416; `squads`: level 7's spotter squads so far, #1404; `whale`: Free the Whale's floats shot, #1380; `grid`: Grid Down's lit share, darkness, arc flash, #1406), the gaps with
 *     nothing shootable (`pacingMetrics`), the boss's framing (`bossFraming`) and the run after its defeat (`bossTail`, #1006), how hard the run was for the player
 *     (`challengeMetrics`, #1058: score and kill shares, bunching, the boss's time to kill), and the flicker spikes on the pacing gate's measure (`flicker.mjs` `sceneFlicker`, #2079: a scene region that
 *     jumps in brightness for one step and comes back, the next step), and how long one picture is held (`still`, `stillPicture.mjs`, #2418);
 *   - `sheet.jpg`: a contact sheet, a frame every `--every` seconds, each with its time, track and counts on a strip under it (a red
 *     one: nothing shootable), the first thing to look at;
 *   - `frames/`: the sheet's frames at full size.
 * Options: --level level6 --daily 2027-01-04 (that UTC day's Daily Run, #2618: its world, seed, rule and night from the game's own modules; into `daily-<day>/`, or `daily-<day>-phone/`) --rule <id> (a Daily Run under that house rule, #2417: `DAILY_RULES`, or a dare in `DARE_RULES`, in src/levels/dailyRules.ts; the folder ends in the id) --phone (an upright touch phone, 390x844) --phone-side (the same phone held sideways, 844x390, #3304; `--size 844x390` rides as a mouse player) --phone-browser / --phone-browser-side (that phone in Safari, its bars on screen, 390x664 and 750x342, #3326) --tablet (an upright touch iPad, 820x1180, #3100) --night (the level's Night Ride, #2329) --rare (a player who has ridden the level before, so a seed that has its world's rare visitor shows it, #2561: 1 and 5 do, 1337 doesn't) --size 960x540 --step 100 (ms of game time a step) --every 2 (s between sheet frames)
 *   --seed 1337 --quality low --no-fire (nothing shot: every enemy stays) --seconds <cap> --url <preview>
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { arg, launchBrowser, startPreview, stopPreview } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/headless.mjs'
import { virtualFrames } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/virtualTime.mjs'
import { PLAYER_HITS_PER_SECOND, arrivalGap, bossAim, bossChainProblems, bossAimSummary, bossEndingProblems, bossFraming, bossScoreStill, bossTail, bossTailSummary, CARD_SHARE_MAX, CARD_WINDOW_SECONDS, cardMetrics, chainLosses, championFight, challengeMetrics, challengeSummary, pacingMetrics, rideEnding, scoreBySummary, trickMetrics, trickSummary } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/e2e/pacingMetric.mjs'
import { buildFingerprint } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/e2e/buildFingerprint.mjs'
import { PHONE_SIZE, bossAimSample } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/e2e/rideFigures.mjs'
import { REVIEW_DEFAULTS, deviceFlag, mouseNote, reviewFolder, reviewHits, reviewSeed, reviewShape, dailyRide, dailyRule, reviewVariant, sheetColumns, stripHeight, wrapLabel } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/reviewRun.mjs'
import { turnedRideName } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/e2e/shards.mjs'
import { FLICKER_PROBE, flickerSummary, sceneFlicker } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/flicker.mjs'
import { stillLines, stillMetrics } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/stillPicture.mjs'
import { goldenSight, phoneGoldenProblem } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/goldenSight.mjs'
import { thinLines, thinMetrics } from '/home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/thinSpells.mjs'

/** The Daily Run of a UTC day (#2618), its world, seed and rule from the game's own modules, or none. */
const DAILY = process.argv.includes('--daily') ? await dailyRide(arg('daily')) : null
const typed = ['level', 'seed', 'rule', 'night', 'rare'].filter((f) => process.argv.includes(`--${f}`))
if (DAILY && typed.length) throw new Error(`--daily: the day decides --${typed.join(', --')}`)
const LEVEL = DAILY?.level ?? arg('level', 'level6')
const SHAPE = reviewShape({ size: arg('size'), device: deviceFlag(process.argv) })
const { size: SIZE, touch: TOUCH } = SHAPE
if (mouseNote(SHAPE)) console.log(`ride review: ${mouseNote(SHAPE)}`)
const VARIANT = reviewVariant(LEVEL, process.argv.includes('--night') || DAILY?.rule?.variant === 'night')
/** A Daily Run's house rule (#2417), or none. */
const RULE = DAILY ? DAILY.rule : arg('rule') ? await dailyRule(arg('rule')) : null
/** How many times as fast as the rider's clock level time runs (Full Steam, `DailyRule.pace`). */
const PACE = RULE?.pace ?? 1
/** The rider's ms a step: the default is the same step of the level at any pace, as the game moves by the step (#3335). */
const STEP_MS = Number(arg('step', REVIEW_DEFAULTS.stepMs / PACE))
const LEVEL_STEP_S = (STEP_MS / 1000) * PACE
const EVERY_S = Number(arg('every', 2))
const SEED = DAILY?.seed ?? reviewSeed(arg('seed'))
const QUALITY = arg('quality', REVIEW_DEFAULTS.quality)
const FIRE = !process.argv.includes('--no-fire')
/** Hits a game second (#1746: `--hits 1.5` plays as a weaker player, to see what the combo pays one); the pacing gate's rate by default. */
const HITS = reviewHits(arg('hits'))
/** A weaker player than the gate's, whose ride is judged on how it ends (#3024, #3055). */
const WEAK = FIRE && HITS < PLAYER_HITS_PER_SECOND
const CAP_S = Number(arg('seconds', REVIEW_DEFAULTS.capSeconds))
const [WIDTH, HEIGHT] = SIZE.split('x').map(Number)
/** The label's own strip under each frame, so it covers none of the HUD. */
const STRIP = stripHeight(WIDTH)
/** Ride as a player who has finished the level before, so the seed decides its rare visitor (#2561). */
const RARE = process.argv.includes('--rare')
/** Fire each loaded Showstopper (#2353) once this many enemies are in its reach; by default the player never does, so the figures stay the gate's. `--showstopper boss`: at the boss's open weak points instead. */
const SHOWSTOPPER_AT = process.argv.includes('--showstopper') ? 4 : 0
const BLAST_BOSS = arg('showstopper') === 'boss'
const OUT = path.resolve(arg('out'))
const FRAMES = path.join(OUT, 'frames')
const LOAD_TIMEOUT_MS = 300_000
const EPOCH = Date.UTC(2026, 0, 1)
const BUDGETS = JSON.parse(fs.readFileSync(new URL('../budgets.json', 'file:///home/user/shooterCoaster/.claude/worktrees/agent-a1b8315c00ac7785e/scripts/rideReview.mjs'), 'utf8'))

/** Hits a second a firing review puts on level 4's ice block while it is on screen (#1383): half the blaster's 16 shots a second, a rider holding the trigger on it. */
const MAMMOTH_HITS_PER_SECOND = 8

/** Levels a weak player's review fails on when their unbeaten boss isn't there as the run ends; the others only print it (#3055): level 1 by day (#3024) and by night (#3039), level 2 by day, level 5 (#3048), level 7 (#3053), level 8 (#3096). */
const ENDS_ON_ITS_BOSS = ['level1', 'level2', 'level5', 'level7', 'level8']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** What a frame's label says. */
function labelParts(row) {
  const parts = [`${row.t.toFixed(1)} s`, `track ${row.track.toFixed(3)}`, `shootable ${row.targets} (hidden ${row.occluded}, specks ${row.tiny}, live ${row.live})`]
  if (row.bossStage === 'active') parts.push(`boss ${row.bossFramed ? 'framed' : 'OUT OF SIGHT'}${row.bossCrown > 1 ? ', CUT OFF at the top' : ''}`)
  if (row.barker) parts.push(`${row.barker.colour} called ${row.barker.called}`)
  if (row.wind) parts.push(`gust ${row.wind > 0 ? '→' : '←'} ${Math.round(Math.abs(row.wind) * 100)}%`)
  if (row.charged) parts.push(`${row.charged} jelly charged`)
  if (row.catch && row.catch.stage !== 'waiting') parts.push(`climber ${row.catch.stage}`)
  if (row.whale?.ramHeld) parts.push('WHALE RAM, eye held open')
  if (row.bossAboard != null) parts.push(`YETI ABOARD car ${row.bossAboard + 1}`)
  if (row.grid) parts.push(`city ${Math.round(row.grid.litShare * 100)}% lit`)
  return parts
}

/** Puts a frame's label on its strip, on a page of its own: `(jpeg in base64, parts, targets) => jpeg`. */
async function labeller(browser) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT + STRIP } })
  await page.setContent(`<style>
    body { margin: 0; background: #111 }
    img { display: block; width: ${WIDTH}px; height: ${HEIGHT}px }
    div { height: ${STRIP}px; display: grid; place-content: center; text-align: center; white-space: pre; color: #fff; font: 600 15px/18px system-ui, sans-serif }
  </style><img><div></div><script>window.wrapLabel = ${wrapLabel}</script>`)
  return async (jpeg, parts, targets) => {
    await page.evaluate(async ([jpeg, parts, targets]) => {
      const img = document.querySelector('img')
      const label = document.querySelector('div')
      img.src = `data:image/jpeg;base64,${jpeg}`
      await img.decode()
      const measure = document.createElement('canvas').getContext('2d')
      measure.font = getComputedStyle(label).font
      label.textContent = window.wrapLabel(parts, (line) => measure.measureText(line).width <= innerWidth - 12).join('\n')
      label.style.background = targets > 0 ? 'rgb(20,90,40)' : 'rgb(170,20,20)'
    }, [jpeg, parts, targets])
    return page.screenshot({ type: 'jpeg', quality: 90 })
  }
}

async function run(browser, url) {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(FRAMES, { recursive: true })
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, hasTouch: TOUCH, isMobile: TOUCH })
  const labelled = await labeller(browser)
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))
  await page.clock.install({ time: EPOCH })
  await page.clock.pauseAt(EPOCH + 1000)
  await page.addInitScript(virtualFrames, SEED)
  if (!process.argv.includes('--draw')) await page.addInitScript(() => {
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) for (const f of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements','clear','blitFramebuffer','generateMipmap']) if (C.prototype[f]) C.prototype[f] = () => {}
  })
  await page.addInitScript({ content: (process.argv.includes('--near') ? 'window.__NEAR=1;' : '') + 'window.__LEVEL=' + JSON.stringify(LEVEL) + ';' + fs.readFileSync('/tmp/claude-0/-home-user-shooterCoaster/102fcad8-b375-5209-afc9-66044c9507c1/scratchpad/gp3369-tools/prelude.js','utf8') + ';window.__EDIT = (l, e, h) => {' + (arg('tweak') ? fs.readFileSync(arg('tweak'), 'utf8') : '') + '}' })
  const cdp = await page.context().newCDPSession(page)
  const started = Date.now()
  const hook = (fn, a) => page.evaluate(fn, a)
  const frame = async (ms) => {
    if (ms > 0) await page.clock.runFor(ms)
    await page.evaluate(() => window.__clipFrame())
    await page.evaluate((m) => window.__clipAnimations(m), ms)
  }
  const settle = async (label, ms, fn) => {
    const deadline = Date.now() + LOAD_TIMEOUT_MS
    while (!(await page.evaluate(fn).catch(() => false))) {
      if (Date.now() > deadline) throw new Error(`review: timed out waiting for ${label}`)
      await frame(ms)
      await sleep(200)
    }
  }

  await page.goto(`${url}/?e2e=1&seed=${SEED}&quality=${encodeURIComponent(QUALITY)}`)
  await settle('the game to boot', 50, () => window.__SC_TEST__?.levels().length > 0 && window.__SC_TEST__.frames >= 3)
  const known = await hook((id) => window.__SC_TEST__.levels().some((l) => l.id === id), LEVEL)
  if (!known) throw new Error(`review: unknown level ${LEVEL}`)
  if (RARE) await hook((level) => window.__SC_TEST__.setSavedScores({ [level]: { level, score: 1, maxScore: 1, stars: 1, timestamp: 1 } }), LEVEL)
  if (DAILY || RULE) await hook(([id, rule, day]) => window.__SC_TEST__.startRuled(id, rule ?? undefined, day), [LEVEL, RULE, DAILY?.dateKey])
  else await hook(([id, variant]) => window.__SC_TEST__.startLevel(id, undefined, variant), [LEVEL, VARIANT])
  // Held at the start while the level's chunk and shaders load (`clip.mjs`), so the run starts with the full timer.
  await hook(() => {
    const t = window.__SC_TEST__
    t.rideTo = 0
    t.timerStep = 0
    t.rideRate = 0
  })
  await settle('the level to load', STEP_MS, () => {
    const t = window.__SC_TEST__
    return t.phase() === 'playing' && t.levelReady() && t.rideTo === null
  })
  await hook(([fire, rate, probe]) => {
    const t = window.__SC_TEST__
    t.timerStep = null
    t.rideRate = null
    t.autoFire(fire, rate)
    t.probeScene(probe)
  }, [FIRE, HITS, FLICKER_PROBE])

  const samples = []
  const probes = []
  const sheet = []
  let nextSheet = 0
  for (let step = 0; ; step++) {
    // The probe leaves the gun out (#3068), so a frame the sheet may take is drawn again with it. Level time runs a step at most.
    const pictured = !samples.length || samples.at(-1).t + LEVEL_STEP_S >= nextSheet - 1e-3
    await hook((on) => { window.__SC_TEST__.probeKeepsGun = on }, pictured)
    await frame(STEP_MS)
    const { exposed, ...row } = await hook(([fire, crackPerStep, strikesPerStep, showstopperAt, blastBoss]) => {
      const t = window.__SC_TEST__
      const blast = showstopperAt ? t.fireShowstopper(showstopperAt, blastBoss) : 0
      const st = t.stats()
      const w = t.nextWave()
      const sight = t.sight()
      const boss = t.boss()
      const row = {
        t: w ? sight.levelTime : null,
        phase: st.phase,
        blast,
        track: t.rideProgress,
        targets: sight.shootable, ids: sight.ids, near: window.__NEAR ? t.shootablePoints(500).map((p) => p.id) : undefined,
        byType: sight.byType,
        px: sight.pxByType,
        occluded: sight.occluded,
        tiny: sight.tiny,
        live: st.liveEnemies,
        kills: st.kills,
        score: st.score,
        bossHp: boss.stage === 'active' ? boss.hpFraction : null,
        combo: st.combo,
        lapses: st.comboLapses,
        saved: st.climbersSaved,
        whippers: st.whippers,
        bystanders: st.onScreenBystanders,
        encore: sight.encore,
        bossStage: sight.bossStage,
        bossFramed: sight.bossFramed,
        bossAboard: sight.bossAboard,
        bossCrown: sight.bossCrown == null ? null : Math.round(sight.bossCrown * 100) / 100,
        bunch: sight.bunch,
        golden: sight.goldenTarget,
        barker: sight.barker,
        card: t.waveCards().card,
        waveLine: t.waveCards().line,
        wind: sight.wind,
        windReads: sight.windReads,
        charged: sight.chargedJellies,
        fed: sight.fedGolems,
        freeze: sight.freeze,
        striker: null,
        mammoth: null,
        bridge: t.bridge(),
        whale: t.whaleRescue(),
        moorings: null,
        sluice: null,
        catch: t.theCatch(),
        champion: t.champion(),
        squads: t.runTally().squads,
        grid: t.grid(),
        bossOnScreen: boss.exposed.filter((e) => e.onScreen).length,
        exposed: boss.exposed.map(({ id, open, onScreen, ndcX, ndcY }) => ({ id, open, onScreen, ndcX, ndcY })),
        bossAimAt: boss.exposed.filter((e) => e.open).map((e) => [e.ndcX, e.ndcY].map((v) => Math.round(v * 100) / 100)),
        bossTell: boss.stage === 'incoming',
        // #2261: the boss's projectiles in the air, how many of them the rider can shoot, and what has got through so far.
        balls: boss.projectiles.map((p) => [p.ndcX, p.ndcY].map((v) => Math.round(v * 100) / 100)),
        ballsOpen: sight.ids.filter((id) => id.startsWith('boss-projectile:')).length,
        splats: t.bossEvents.splat,
        smears: t.bossEvents.smear,
        // #2005: how tall the boss's body stands on screen (CSS px, its projected box clipped to the viewport).
        bossPx: boss.box ? Math.round(Math.max(0, Math.min(boss.box.maxY, innerHeight) - Math.max(boss.box.minY, 0))) : null,
      }
      // Ring the Bell (#1368): a firing review hits the pad at the model player's rate (`strikesPerStep`, #2009) while it is
      // in view, so the sheet shows the puck climb, the ring, then the shells.
      const striker = t.striker()
      if (striker) {
        if (fire && striker.rungAt === null && striker.padOnScreen) {
          window.__reviewStrikes = (window.__reviewStrikes ?? 0) + strikesPerStep
          for (; window.__reviewStrikes >= 1; window.__reviewStrikes -= 1) t.strikePad()
        }
        row.striker = { pad: striker.padOnScreen, shells: striker.shellsOnScreen, rung: striker.rungAt !== null, notches: Math.round(striker.notches * 10) / 10, rungAt: striker.rungAt }
      }
      // Level 7's Big Screen (#1520).
      const screen = t.bigScreen()
      if (screen) row.screen = { inView: screen.inView, mode: screen.mode, onAir: screen.onAir, renders: screen.renders, cuts: screen.cuts, kills: screen.kills }
      // Overgrowth (#1415): the run's creepers so far.
      row.overgrowth = t.overgrowth()
      // The Mammoth in the Glacier (#1383): a firing review holds the trigger on the block while it is on screen
      // (`crackPerStep`), so the sheet shows the cracks spread, the burst, then the stampede.
      const mammoth = t.mammoth()
      if (mammoth) {
        if (fire && mammoth.freedAt === null && mammoth.blockOnScreen) {
          window.__reviewCracks = (window.__reviewCracks ?? 0) + crackPerStep
          window.__reviewCracks -= t.crackMammoth(Math.floor(window.__reviewCracks))
        }
        row.mammoth = { block: mammoth.blockOnScreen, seen: mammoth.onScreen, hits: mammoth.hits, freedAt: mammoth.freedAt, running: mammoth.running, flung: mammoth.flung }
      }
      // Slip the Moorings (#1399): a firing review shoots the shackles as soon as they are up, so the sheet shows the cargo fall.
      const moorings = t.moorings()
      if (moorings) {
        if (fire && moorings.releasedAt === null) t.slipMoorings()
        const now = t.moorings()
        row.moorings = { released: now.releasedAt, falling: now.falling, shot: now.shot }
      }
      // Shut the falls (#1416): a firing review shuts the gate once its glyph is shootable, so the sheet shows the shrine.
      const sluice = t.sluice()
      if (sluice) {
        if (fire && sluice.shutAt === null && sight.ids.includes('sluice-glyph')) t.shutFalls()
        row.sluice = { glyph: sluice.glyphOnScreen, framed: sluice.glyphFramed && sluice.shutAt === null, masks: sluice.masksOnScreen, shut: sluice.shutAt !== null, dry: sluice.dryFront }
      }
      // The Singing Geode (#1413): a firing review shoots its crystal once it is in view, so the sheet shows the cavern outlined.
      const geode = t.geode()
      if (geode) {
        if (fire && geode.sangAt === null && geode.crystalOnScreen) t.singGeode()
        row.geode = { crystal: geode.crystalOnScreen, framed: geode.crystalFramed && geode.sangAt === null, sangAt: t.geode().sangAt }
      }
      // The dune slip (#1364): a firing review shoots the crack once it is shootable, so the sheet shows the slide.
      if (sight.ids.includes('dune-slip-crack')) row.slip = { crack: true, shot: fire && t.slipDune() }
      return row
    }, [FIRE, (MAMMOTH_HITS_PER_SECOND * STEP_MS) / 1000, (HITS * STEP_MS) / 1000, BLAST_BOSS ? 1 : SHOWSTOPPER_AT, BLAST_BOSS])
    const s = { ...row, ...bossAimSample(exposed) }
    if (s.phase !== 'playing' || s.t == null) {
      if (samples.length) break
      continue
    }
    samples.push(s)
    probes.push({ t: s.t, luma: await hook(() => window.__SC_TEST__.sceneLuma()) })
    if (s.t >= nextSheet) {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 })
      const file = path.join(FRAMES, `${String(sheet.length + 1).padStart(3, '0')}.jpg`)
      fs.writeFileSync(file, await labelled(shot.data, labelParts(s), s.targets))
      sheet.push({ t: s.t, file })
      nextSheet = Math.floor(s.t / EVERY_S) * EVERY_S + EVERY_S
    }
    // A blast gets a frame of its own, its figure open; after the block above, which sets the next frame when both fall on one step.
    if (s.blast > 0) nextSheet = Math.min(nextSheet, s.t + 0.2)
    if (step % 50 === 0) console.log(`review: ${s.t.toFixed(1)} s of level time (${Math.round((Date.now() - started) / 1000)} s)`)
    if (s.t >= CAP_S) break
  }
  const end = samples.at(-1).t + LEVEL_STEP_S
  const errors = await hook(() => window.__SC_TEST__.errors)
  // The run's end (#1058): its final score and enemies for the challenge measures.
  const result = await hook((id) => {
    const t = window.__SC_TEST__
    const { score, kills, targetsHit, totalEnemies } = t.stats()
    const level = t.levels().find((l) => l.id === id)
    return { score, maxScore: level?.maxScore ?? 0, starThresholds: level?.starThresholds ?? [], ...t.runTally(), jellies: t.jellies(), medalRun: t.medalRun(), medals: t.levelMedalIds(id).map((m) => [m, t.medalsWon().includes(m)]), golemFeeds: t.golemFeeds(), hits: { hit: targetsHit, of: totalEnemies, kills } }
  }, LEVEL)
  const waves = await hook(() => window.__W)
  return { waves, samples, probes, sheet, end, result, errors: [...errors, ...pageErrors], renderSeconds: Math.round((Date.now() - started) / 1000) }
}

function contactSheet(sheet) {
  const cols = sheetColumns(sheet.length, WIDTH, HEIGHT + STRIP)
  const rows = Math.ceil(sheet.length / cols)
  const file = path.join(OUT, 'sheet.jpg')
  const w = 384
  const h = Math.round((w * (HEIGHT + STRIP)) / WIDTH)
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(FRAMES, '%03d.jpg'),
    '-vf', `scale=${w}:${h},tile=${cols}x${rows}:padding=4:color=black`, '-frames:v', '1', '-q:v', '4', file,
  ])
  return file
}

const round = (x, p = 2) => Number(x.toFixed(p))

let preview, browser
try {
  const given = arg('url')
  if (!given) preview = await startPreview({ dist: arg('dist', 'dist') })
  const url = given ?? preview.url
  const build = buildFingerprint(await (await fetch(`${url}/`)).text())
  browser = await launchBrowser()
  const r = await run(browser, url)
  const pacing = pacingMetrics(r.samples, r.end)
  const blasts = r.samples.filter((s) => s.blast > 0).map((s) => `${s.blast} at ${s.t.toFixed(1)} s`)
  const cards = cardMetrics(r.samples)
  const arriving = arrivalGap(r.samples)
  const boss = bossFraming(r.samples, r.end)
  const tail = bossTail(r.samples, STEP_MS / 1000)
  const aim = bossAim(r.samples, boss)
  const challenge = challengeMetrics(r.samples, r.result, boss)
  const flicker = sceneFlicker(r.probes)
  const still = stillMetrics(r.samples, r.probes)
  const thin = thinMetrics(r.samples, r.end)
  // Not gated: a strobe faster than the gate's 0.5 s (#2029).
  const flickerEveryStep = sceneFlicker(r.probes, STEP_MS / 1000).slice(0, 5)
  // Where a 2×+ chain broke, and the boss's stage then (#2128: its arrival holds the chain; #2170: its fight keeps it).
  const lost = chainLosses(r.samples.filter((s) => s.t !== null))
  const golden = goldenSight(r.samples, STEP_MS / 1000)
  const champion = championFight(r.samples)
  const report = { waves: r.waves, end: r.end, result: r.result,
    level: LEVEL, daily: DAILY?.dateKey ?? null, build, seed: SEED, size: SIZE, touch: TOUCH, variant: VARIANT, rule: RULE?.id ?? null, stepMs: STEP_MS, fired: FIRE, quality: QUALITY, playerHits: HITS, capSeconds: CAP_S, renderSeconds: r.renderSeconds,
    pacing, arrivalGap: arriving, cards, boss, bossAim: aim, chainLosses: lost, ending: WEAK ? rideEnding(r.samples, r.end, lost) : null, bossTail: tail, challenge, hits: r.result.hits, still, thin, golden, champion, flicker, flickerEveryStep, airbursts: r.result.airbursts ?? [], drakeCatches: r.result.drakeCatches ?? [], score: r.result.score, scoreBy: r.result.scoreBy ?? {}, tricks: trickMetrics(r.result.score, r.result.scoreBy ?? {}, r.result.tricks ?? []), golemFeeds: r.result.golemFeeds ?? {},
    timeline: r.samples.map((s) => ({ ...s, t: round(s.t), track: round(s.track, 3) })),
    sheet: r.sheet.map((f) => ({ t: round(f.t), file: path.relative(OUT, f.file) })),
    errors: r.errors,
  }
  fs.writeFileSync(path.join(OUT, 'review.json'), JSON.stringify(report, null, 1))
  const sheetFile = contactSheet(r.sheet)
  console.log(`review: ${DAILY ? `Daily Run of ${DAILY.dateKey}, ${RULE?.line ?? 'no house rule'}: ` : ''}${LEVEL}${VARIANT === 'night' ? ` ${turnedRideName(LEVEL)}` : ''} at ${SIZE}, ${r.samples.length} steps in ${r.renderSeconds} s, ${FIRE ? 'firing' : 'unfired'}`)
  if (SHOWSTOPPER_AT) console.log(`  Showstoppers: ${blasts.join(', ') || 'none fired'}`)
  console.log(`  nothing shootable ${(pacing.noTargetShare * 100).toFixed(0)}% of ${pacing.runSeconds.toFixed(0)} s; gaps ≥ 1 s:`)
  for (const g of pacing.gaps) console.log(`    ${g.start.toFixed(1)} s for ${g.seconds.toFixed(1)} s (track ${g.track.toFixed(3)})`)
  if (arriving) console.log(`  as the boss arrives: nothing shootable from ${arriving.start.toFixed(1)} s for ${arriving.seconds.toFixed(1)} s (its tell is not in the share or the gaps)`)
  if (boss) {
    console.log(`  boss: arrives ${boss.arrivedAt.toFixed(1)} s, shootable ${boss.framedSeconds.toFixed(1)} of ${boss.fightSeconds.toFixed(0)} s, ` +
      `longest out of sight ${boss.longestUnframed.seconds.toFixed(1)} s from ${boss.longestUnframed.start.toFixed(1)} s`)
  } else console.log('  boss: never reached its fight')
  if (aim) console.log(`  boss aim: ${bossAimSummary(aim)}`)
  // #2172: a boss that keeps itself whole in frame says how high its crown stands; any step it is over the top edge is counted.
  const crowns = r.samples.filter((s) => s.bossStage === 'active' && s.bossCrown != null)
  if (crowns.length) {
    const cut = crowns.filter((s) => s.bossCrown > 1)
    const top = Math.max(...crowns.map((s) => s.bossCrown))
    console.log(`  boss crown: highest ${top.toFixed(2)} up the frame, cut off ${cut.length} of ${crowns.length} steps${cut.length ? ` (${cut.slice(0, 6).map((s) => `${s.t.toFixed(1)} s`).join(', ')})` : ''}`)
  }
  if (boss) {
    const score = bossScoreStill(r.samples, STEP_MS / 1000)
    console.log(`  boss score: ${score.seconds > 0 ? `longest still under fire ${score.seconds.toFixed(1)} s from ${score.start.toFixed(1)} s` : 'moved with every hit'}; hits landed every ${score.hitGap.toFixed(1)} s at worst`)
  }
  for (const line of [...thinLines(thin), ...stillLines(still)]) console.log(`  ${line}`)
  console.log(`  after the boss: ${bossTailSummary(tail)}`)
  console.log(`  challenge: ${challengeSummary(challenge)}`)
  console.log(`  wave cards: a full-size card up ${(cards.share * 100).toFixed(0)}% of 0-${CARD_WINDOW_SECONDS} s (at most ${CARD_SHARE_MAX * 100}%), longest ${cards.longestSeconds.toFixed(1)} s`)
  console.log(`  combo lost: ${lost.map((l) => `${l.t.toFixed(1)} s (${l.chain}, boss ${l.bossStage}${l.lapsed ? '' : ', a hazard'})`).join(', ') || 'never'}`)
  const bossChain = bossChainProblems(LEVEL, lost)
  // Gated for the default player only: a weaker one (`--hits`) may still lose it.
  if (bossChain.length && HITS === PLAYER_HITS_PER_SECOND) {
    console.log(`  CHAIN LOST IN THE BOSS FIGHT: ${bossChain.join('; ')}`)
    process.exitCode = 1
  }
  const ending = WEAK ? bossEndingProblems(LEVEL, r.samples, r.end, lost) : []
  if (ending.length) {
    const gated = ENDS_ON_ITS_BOSS.includes(LEVEL)
    console.log(`  THE RIDE ENDS ON NOTHING${gated ? '' : ' (not gated)'}: ${ending.join('; ')}`)
    if (gated) process.exitCode = 1
  }
  // Where the score came from (#1746): the largest source first, what no source tallied as `other`.
  console.log(`  ${scoreBySummary(r.result.score, r.result.scoreBy ?? {})}`)
  console.log(`  ${trickSummary(report.tricks)}`)
  // The stars the run earns (#2206): its score over maxScore against the level's star thresholds, combo included.
  const share = r.result.maxScore > 0 ? Math.round(r.result.score) / r.result.maxScore : 0
  console.log(`  stars: ${r.result.starThresholds.filter((t) => share >= t).length} of 3 (score ${share.toFixed(2)}x maxScore; thresholds ${r.result.starThresholds.join(' / ')})`)
  // The level's medals this run won and missed (#2463), with what they read.
  const { medalRun, medals } = r.result
  if (medalRun) {
    const names = (won) => medals.filter((m) => m[1] === won).map((m) => m[0]).join(', ') || 'none'
    console.log(`  medals: won ${names(true)}; missed ${names(false)} (boss ${medalRun.bossSeconds?.toFixed(1) ?? 'not beaten'}${medalRun.bossSeconds === null ? '' : ' s'}, chain ${medalRun.bestCombo}, ${medalRun.hits} of ${medalRun.shotsFired} shots, set pieces: ${[...new Set(medalRun.feats)].join(' / ')})`)
  }
  // #1745: the results' "N of M hit", never over the targets; `kills` is the combo's count (boss parts, bonus targets).
  const { hit, of, kills } = r.result.hits
  console.log(`  results: ${hit} of ${of} hit (${kills} kills counted)${hit > of ? ', MORE HIT THAN TARGETS' : ''}`)
  // The champion (#2648): when it fell, or how much of it was left as it got away.
  if (champion) console.log(`  champion: from ${champion.from.toFixed(1)} s, ${champion.beatenAfter === null ? `got away with ${Math.round(champion.left * 100)}% of its hits left` : `beaten after ${champion.beatenAfter.toFixed(1)} s`}`)
  // Belay duty (#1391): the climbers saved from a pest and the whippers, with the level time of each.
  const belay = { saved: [], whippers: [] }
  for (let i = 1; i < r.samples.length; i++) {
    const [a, b] = [r.samples[i - 1], r.samples[i]]
    for (const k of ['saved', 'whippers']) if (b[k] > a[k] && b.t !== null) belay[k].push(b.t.toFixed(1))
  }
  if (r.samples.at(-1).saved + r.samples.at(-1).whippers > 0) {
    const when = (ts) => (ts.length ? ` (${ts.join(', ')} s)` : '')
    console.log(`  belay duty: ${belay.saved.length} saved${when(belay.saved)}, ${belay.whippers.length} whippers${when(belay.whippers)}`)
  }
  // Level 5's lava bombs (#1377): the kills of each bomb the player burst.
  if (r.result.airbursts?.length) console.log(`  airbursts: ${r.result.airbursts.length}, kills ${r.result.airbursts.join(', ')}`)
  if (r.result.drakeCatches?.length) console.log(`  drakes' bombs: ${r.result.drakeCatches.join(', ')}`)
  const fed = Object.values(r.result.golemFeeds ?? {})
  if (fed.length) console.log(`  golems fed: ${fed.length}, ${fed.reduce((a, b) => a + b, 0)} imps swallowed (feeds ${fed.join(', ')})`)
  // The hidden golden target (#1304): how long the rider has to spot and hit it; a phone under the least fails (#3147).
  console.log(!golden ? '  golden target: never shootable (not out)'
    : golden.total ? `  golden target: shootable ${golden.total.toFixed(1)} s, ${golden.from.toFixed(1)}-${golden.to.toFixed(1)} s, longest stretch ${golden.stretch.toFixed(1)} s`
      : '  golden target: never shootable')
  const goldenProblem = SIZE === PHONE_SIZE ? phoneGoldenProblem(golden) : null
  if (goldenProblem) {
    console.log(`  ${goldenProblem}`)
    process.exitCode = 1
  }
  // The dune slip (#1364): how long its crack was shootable, and when the review shot it.
  const crack = r.samples.filter((s) => s.slip && s.t !== null)
  if (crack.length) {
    const shot = crack.find((s) => s.slip.shot)
    console.log(`  dune slip: crack shootable from ${crack[0].t.toFixed(1)} s${shot ? `, shot at ${shot.t.toFixed(1)} s` : ', not shot'}`)
  }
  // The Barker's Call (#1367): each call's window, and whether a balloon of its colour was ever shootable in it.
  const calls = []
  for (const s of r.samples) {
    if (!s.barker || s.t === null) continue
    if (calls.at(-1)?.colour !== s.barker.colour) calls.push({ colour: s.barker.colour, from: s.t, steps: 0, withCalled: 0 })
    calls.at(-1).steps++
    if (s.barker.called > 0) calls.at(-1).withCalled++
  }
  if (calls.length) {
    console.log(`  barker's call: a called balloon shootable in ${calls.filter((c) => c.withCalled > 0).length} of ${calls.length} calls; ` +
      calls.map((c) => `${c.colour} ${c.from.toFixed(0)} s ${Math.round((100 * c.withCalled) / c.steps)}%`).join(', '))
  }
  // Crosswind (#1398): how long the gusts blew, with something to shoot, and the player's reads.
  const gusty = r.samples.filter((s) => s.wind)
  if (gusty.length) {
    console.log(`  crosswind: gusts ${((gusty.length * STEP_MS) / 1000).toFixed(1)} s, shootable in ${Math.round((100 * gusty.filter((s) => s.targets > 0).length) / gusty.length)}%, ` +
      `${r.samples.at(-1)?.windReads ?? 0} "Read the Wind!" hits`)
  }
  // Charge the Jelly (#1374): how often the player charged a jelly, how many it popped at full charge, how many it left to burst (#3070).
  const { charges, pops, left } = r.result.jellies
  if (charges || pops) {
    const charged = r.samples.filter((s) => s.charged > 0).length
    console.log(`  charge the jelly: ${charges} charging hits, ${pops} popped at full charge, ${left} left and burst; a charged jelly shootable in ${charged} of ${r.samples.length} steps`)
  }
  // Flash Freeze (#1381): the run's statues, those shot to pieces and the player's shots ice stopped short of an enemy.
  const freeze = r.samples.at(-1)?.freeze
  if (freeze?.statues) console.log(`  flash freeze: ${freeze.statues} statues, ${freeze.shatters} shattered, ${freeze.blocked} shots stopped by ice`)
  const stone = Math.max(0, ...r.samples.map((s) => s.freeze?.stone ?? 0))
  if (stone) console.log(`  stone pests: up to ${stone} at once, ${freeze.shatters} shattered`)
  // Spotted! (#1404): how level 7's spotter squads ended.
  const squads = r.result?.squads
  if (squads?.all) console.log(`  spotted!: ${squads.all} squads, ${squads.spotted} spotted the car (${squads.fled} fled), ${squads.blind} blinded`)
  // Cut the rope bridge (#1417): level 8's, when it let go and how its pack ended.
  const bridge = r.samples.findLast((s) => s.bridge)?.bridge
  if (bridge) {
    console.log(`  rope bridge: ${bridge.cutAt === null ? `not cut (${bridge.cuts} of 2 ropes)` : `cut at ${bridge.cutAt.toFixed(1)} s`}, ${bridge.fell} fell, ${bridge.escaped} got away`)
  }
  // A set piece's sample field (`striker`, `sluice`) with `key` set: how long and from when to when.
  const seen = (field, key) => {
    const at = r.samples.filter((s) => s[field]?.[key] && s.t !== null).map((s) => s.t)
    return at.length ? `${((at.length * STEP_MS) / 1000).toFixed(1)} s, ${at[0].toFixed(1)}-${at.at(-1).toFixed(1)} s` : 'never'
  }
  const creepers = r.samples.at(-1)?.overgrowth
  if (creepers?.grown) {
    console.log(`  overgrowth: ${creepers.grown} creepers grown, ${creepers.cut} cut, ${creepers.snagged} snagged (${creepers.lostSeconds.toFixed(2)} s of ride lost)`)
  }
  // Free the Whale (#1380): the floats shot, and when the fourth freed the whale.
  const whale = r.samples.filter((s) => s.whale)
  if (whale.length) {
    const freed = whale.find((s) => s.whale.freed && s.t !== null)
    const rammed = whale.find((s) => s.whale.rammed && s.t !== null)
    const ram = freed ? `; ${rammed ? `rammed the Kraken by ${rammed.t.toFixed(1)} s` : 'no ram'}` : ''
    console.log(`  free the whale: ${whale.at(-1).whale.shot} of ${whale.at(-1).whale.floats} floats shot; ${freed ? `freed at ${freed.t.toFixed(1)} s` : 'never freed'}${ram}`)
  }
  // Ring the Bell (#1368): when the striker's pad and the shells were in view.
  if (r.samples.some((s) => s.striker)) {
    const rungAt = r.samples.find((s) => s.striker?.rungAt != null)?.striker.rungAt
    console.log(`  ring the bell: pad up and on screen ${seen('striker', 'pad')}; ${rungAt != null ? `rung at ${rungAt.toFixed(1)} s` : 'never rung'}; shells on screen ${seen('striker', 'shells')}`)
  }
  // The Big Screen (#1520) faces the rider 23-29 s. Live: a drone films the car with the screen in view (#2008); the
  // low preset shows the still card for it and draws no feed pictures, so this counts the feed on air, not its pictures.
  const screenRows = r.samples.filter((s) => s.screen && s.t !== null)
  if (screenRows.length) {
    const street = screenRows.filter((s) => s.t >= 23 && s.t <= 29)
    const inView = street.filter((s) => s.screen.inView).map((s) => s.t)
    const last = screenRows.at(-1).screen
    const span = inView.length ? `${((inView.length * STEP_MS) / 1000).toFixed(1)} s, ${inView[0].toFixed(1)}-${inView.at(-1).toFixed(1)} s` : 'NEVER, A DEAD FEED'
    console.log(`  big screen: in view 23-29 s ${span}; live ${((screenRows.filter((s) => s.screen.onAir).length * STEP_MS) / 1000).toFixed(1)} s, ` +
      `${last.renders} feed pictures, ${last.cuts} cuts (${last.kills} drones shot)`)
    if (!inView.length) process.exitCode = 1
  }
  // The Mammoth in the Glacier (#1383): the block in view, when it burst, the snowmen it flung.
  const mammothRows = r.samples.filter((s) => s.mammoth && s.t !== null)
  if (mammothRows.length) {
    const block = mammothRows.filter((s) => s.mammoth.block).map((s) => s.t)
    const last = mammothRows.at(-1).mammoth
    const loose = mammothRows.filter((s) => s.mammoth.running && s.mammoth.seen).map((s) => s.t)
    console.log(`  mammoth: block on screen ${block.length ? `${block[0].toFixed(1)}-${block.at(-1).toFixed(1)} s` : 'never'}; ` +
      `${last.freedAt === null ? `still frozen (${last.hits} hits)` : `burst free at ${last.freedAt.toFixed(1)} s, flung ${last.flung}`}; ` +
      `on screen running ${((loose.length * STEP_MS) / 1000).toFixed(1)} s${loose.length ? `, ${loose[0].toFixed(1)}-${loose.at(-1).toFixed(1)} s` : ''}`)
  }
  // The catch (#1393): when the climber fell, and whether the quickdraw caught them or the auto-belay lowered them.
  const caught = r.samples.filter((s) => s.catch && s.t !== null).at(-1)?.catch
  if (caught) {
    const fell = caught.fellAt == null ? 'never fell' : `fell at ${caught.fellAt.toFixed(1)} s`
    const outcome = caught.caughtAt != null ? `caught at ${caught.caughtAt.toFixed(1)} s` : caught.fellAt == null ? '' : 'lowered by the auto-belay'
    console.log(`  the catch: ${fell}${outcome ? `, ${outcome}` : ''}`)
  }
  // Slip the Moorings (#1399): when the ship was released, how long its crates fell and how many were shot.
  const moored = r.samples.filter((s) => s.moorings && s.t !== null)
  if (moored.length) {
    const released = moored.find((s) => s.moorings.released !== null)?.moorings.released
    const falling = moored.filter((s) => s.moorings.falling > 0).map((s) => s.t)
    const fell = falling.length ? `${((falling.length * STEP_MS) / 1000).toFixed(1)} s, ${falling[0].toFixed(1)}-${falling.at(-1).toFixed(1)} s` : 'never'
    console.log(`  slip the moorings: ${released == null ? 'never released' : `released at ${released.toFixed(1)} s`}; crates falling ${fell}, ${moored.at(-1).moorings.shot} shot`)
  }
  // Shut the falls (#1416): when the glyph and the shrine's live masks were in view, and when the gate shut.
  if (r.samples.some((s) => s.sluice)) {
    const shut = r.samples.find((s) => s.sluice?.shut && s.t !== null)
    console.log(`  shut the falls: glyph framed before it shut ${seen('sluice', 'framed')}; up and on screen ${seen('sluice', 'glyph')}; ${shut ? `shut at ${shut.t.toFixed(1)} s` : 'never shut'}; masks on screen ${seen('sluice', 'masks')}`)
  }
  // The Singing Geode (#1413): how long its crystal was framed before it sang (#2030), when it was a target in view, and when it sang.
  if (r.samples.some((s) => s.geode)) {
    const sang = r.samples.find((s) => s.geode?.sangAt != null)
    console.log(
      `  singing geode: crystal framed before it sang ${seen('geode', 'framed')}; a target on screen ${seen('geode', 'crystal')}; ${sang ? `sang at ${sang.geode.sangAt.toFixed(1)} s (level time)` : 'never sang'}`,
    )
  }
  // Grid Down (#1406): the city's lit share as the front crosses it, and after the boss falls.
  const grid = r.samples.filter((s) => s.grid && s.t !== null)
  if (grid.length) {
    const at = (sec) => grid.reduce((best, s) => (Math.abs(s.t - sec) < Math.abs(best.t - sec) ? s : best))
    const marks = [24, 26, 27, 28, 29, 30, 40].map((sec) => `${sec} s ${Math.round(at(sec).grid.litShare * 100)}%`).join(', ')
    console.log(`  grid down: city lit ${marks}; at the end ${Math.round(grid.at(-1).grid.litShare * 100)}%${grid.some((s) => s.grid.relit) ? ' (relit after the boss)' : ''}`)
    // The Helicopter's hub hits (#1408): each relights a district, so the lit share climbs hit by hit before the kill.
    const lit = grid.filter((s) => s.grid.districts > 0 && !s.grid.relit)
    if (lit.length) {
      const steps = lit.filter((s, i) => i === 0 || s.grid.districts !== lit[i - 1].grid.districts)
      const shown = steps.filter((_, i) => i % Math.ceil(steps.length / 8) === 0 || i === steps.length - 1)
      console.log(`  relit by hub hits: ${shown.map((s) => `${s.t.toFixed(1)} s ${s.grid.districts} → ${Math.round(s.grid.litShare * 100)}%`).join(', ')}; at the kill ${lit.at(-1).grid.districts} districts, ${Math.round(lit.at(-1).grid.litShare * 100)}%`)
    }
  }
  // The gate's ceiling is measured on the desktop day ride.
  const ceiling = TOUCH || VARIANT === 'night' ? undefined : BUDGETS.pacing?.[LEVEL]
  console.log(`  ${flickerSummary(LEVEL, flicker, ceiling)}`)
  for (const f of flicker.slice(0, 5)) console.log(`    ${f.region} ${f.count} spikes at ${f.times.slice(0, 6).map((t) => `${t} s`).join(', ')} (Δ${f.peak.toFixed(0)})`)
  const fast = flickerEveryStep[0]
  if (fast) console.log(`    every ${STEP_MS} ms step (not gated, a faster strobe): worst ${fast.count} (${fast.region}, first at ${fast.first.toFixed(1)} s)`)
  if (r.errors.length) console.log(`  page errors:\n    ${r.errors.join('\n    ')}`)
  console.log(`  ${path.relative('.', sheetFile)}, ${path.relative('.', path.join(OUT, 'review.json'))}`)
} finally {
  await browser?.close()
  if (preview) stopPreview(preview.proc)
}
