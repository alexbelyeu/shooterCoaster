#!/usr/bin/env node
/**
 * Renders the level select's pictures from the built game: each world's own day ride at its best moment, with no HUD or gun, to
 * public/worlds/<level id>.webp (#2249). Then the mode tickets' (#3363), rush.webp and
 * tour.webp; tour.webp is made from the worlds' files on disk, so re-render it after any of them.
 *
 *   npm run build && npm run stills                 (cloud sessions: export SC_CHROME first, see docs/COMMANDS.md)
 *   npm run stills -- --only level3,level7          (just those)
 *   npm run stills -- --only rush,tour              (the mode tickets)
 *
 * Options: --seconds 9 (every world at that level time) --url http://localhost:4173 (skip vite preview)
 */
import { arg, launchBrowser, startPreview, stopPreview, waitFrames, webpUnder } from './headless.mjs'
import { BOSS_CHECKS } from '../e2e/bossChecks.mjs'
import fs from 'node:fs'
import path from 'node:path'

/** `seconds`: the level time its landmark and targets stand in view together; `maxKB`: a busy frame's own cap, so the ten stay under 200 KB. */
const WORLDS = {
  level1: { seconds: 23.6, maxKB: 28 },
  level2: { seconds: 24 },
  level3: { seconds: 20.5 },
  level4: { seconds: 20, maxKB: 16.5 },
  level5: { seconds: 13, maxKB: 13.5 },
  level6: { seconds: 6 },
  level7: { seconds: 23.7 },
  level8: { seconds: 21.5, maxKB: 12.5 },
  level9: { seconds: 24, maxKB: 14.5 },
  level10: { seconds: 24.5 },
}
const NEW_WORLD = { seconds: 10 }
/** The Boss Rush's picture: the Magma Titan reared over the track, where the smoke's boss step meets him; `clip` of the shot brings him nearer. */
const RUSH_BOSS = { ...BOSS_CHECKS.find((c) => c.level === 'level5'), clip: { x: 88, y: 0, width: 768, height: 432 } }
const BOSS_STEP_S = 0.1
/** What the modes' pictures are kept as: `ModeTicket`'s `kind`. */
const MODES = { rush: shootRush, tour: shootTour }
const ONLY = arg('only')?.split(',')
const OUT = 'public/worlds'
/** Shot at twice the size it is kept at, so rails and far props come down smooth. */
const SHOT = { width: 1024, height: 576 }
const STILL = { width: 512, height: 288 }
const MAX_KB = 32
const SEED = 7
/** Most level time a slow software-rendered frame may step, so enemies and effects move as they do in play. */
const MAX_STEP_S = 0.1
/** The 3D view's canvas (three marks it); the HUD's track map is one too. */
const VIEW = 'canvas[data-engine]'
const TIMEOUT = 120_000

async function openGame(browser, url) {
  const page = await browser.newPage({ viewport: SHOT })
  await page.goto(`${url}/?e2e=1&quality=high`)
  await page.waitForFunction(() => window.__SC_TEST__?.levels().length > 0, null, { timeout: TIMEOUT })
  return page
}

async function openRide(browser, url) {
  const page = await openGame(browser, url)
  await page.addStyleTag({ content: `body * { visibility: hidden !important; } ${VIEW} { visibility: visible !important; }` })
  return page
}

async function hideGun(page, id) {
  if (!(await page.evaluate(() => window.__SC_TEST__.hideGun()))) throw new Error(`stills: ${id} has no gun to hide`)
  await waitFrames(page, 3)
}

async function shootWorld(browser, url, id) {
  const world = WORLDS[id] ?? NEW_WORLD
  const seconds = Number(arg('seconds', world.seconds))
  const page = await openRide(browser, url)
  await page.evaluate(
    ([level, seconds, maxStep, seed]) => {
      const t = window.__SC_TEST__
      t.timerStepMax = maxStep
      t.rideRate = 1
      t.stopAtLevelTime = seconds
      t.startLevel(level, seed)
    },
    [id, seconds, MAX_STEP_S, SEED],
  )
  await page.waitForFunction(
    (target) => {
      const t = window.__SC_TEST__
      return t.phase() === 'playing' && t.levelReady() && t.sight().levelTime >= target
    },
    seconds,
    { timeout: TIMEOUT, polling: 200 },
  )
  await hideGun(page, id)
  const png = await page.locator(VIEW).screenshot({ timeout: TIMEOUT })
  const shot = await webpUnder(page, png, { ...STILL, maxBytes: (world.maxKB ?? MAX_KB) * 1024 })
  await page.close()
  return shot
}

/** The ride frozen in front of the boss and only the boss moving, until it has risen. */
async function shootRush(browser, url) {
  const { level, rideTo, settleS, clip } = RUSH_BOSS
  const page = await openRide(browser, url)
  await page.evaluate(
    ([level, seed]) => {
      const t = window.__SC_TEST__
      t.holdLevelTime = true
      t.startLevel(level, seed)
    },
    [level, SEED],
  )
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing' && window.__SC_TEST__.levelReady(), null, { timeout: TIMEOUT, polling: 200 })
  await page.evaluate((at) => {
    const t = window.__SC_TEST__
    t.rideTo = at
    t.setTimeScale(0)
  }, rideTo)
  await waitFrames(page, 2)
  await page.evaluate((step) => {
    const t = window.__SC_TEST__
    t.bossStep = step
    t.summonBoss()
  }, BOSS_STEP_S)
  await page.waitForFunction(() => window.__SC_TEST__.bossEvents.spawn > 0, null, { timeout: TIMEOUT, polling: 100 })
  await waitFrames(page, Math.round(settleS / BOSS_STEP_S))
  await hideGun(page, level)
  const png = await page.screenshot({ clip, timeout: TIMEOUT })
  const shot = await webpUnder(page, png, { ...STILL, maxBytes: MAX_KB * 1024 })
  await page.close()
  return shot
}

/** Each world's picture cut to its middle, where the landmark and rails are. */
async function shootTour(browser, _url, worlds) {
  const page = await browser.newPage({ viewport: SHOT })
  const pictures = worlds.map((id) => `<img src="data:image/webp;base64,${fs.readFileSync(path.join(OUT, `${id}.webp`), 'base64')}">`)
  await page.setContent(`<style>
    body { margin: 0; height: 100vh; display: grid; grid: repeat(2, minmax(0, 1fr)) / repeat(${Math.ceil(worlds.length / 2)}, minmax(0, 1fr)); gap: 8px; background: #1b110d; }
    img { width: 100%; height: 100%; object-fit: cover; }
  </style>${pictures.join('')}`)
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  const shot = await webpUnder(page, await page.screenshot(), { ...STILL, maxBytes: MAX_KB * 1024 })
  await page.close()
  return shot
}

let preview
try {
  const browser = await launchBrowser()
  const given = arg('url')
  if (!given) preview = await startPreview()
  const url = given ?? preview.url
  const page = await openGame(browser, url)
  const worlds = await page.evaluate(() => window.__SC_TEST__.levels().map((l) => l.id))
  await page.close()
  const all = [...worlds, ...Object.keys(MODES)]
  const unknown = ONLY?.filter((id) => !all.includes(id)) ?? []
  if (unknown.length) throw new Error(`stills: no level or mode ${unknown.join(', ')}`)
  fs.mkdirSync(OUT, { recursive: true })
  for (const id of ONLY ?? all) {
    const { webp, quality } = await (MODES[id] ?? shootWorld)(browser, url, MODES[id] ? worlds : id)
    const file = path.join(OUT, `${id}.webp`)
    fs.writeFileSync(file, webp)
    console.log(`stills: ${file} ${STILL.width}x${STILL.height} q${quality} ${(webp.length / 1024).toFixed(1)} KB`)
  }
  await browser.close()
} finally {
  if (preview) stopPreview(preview.proc)
}
