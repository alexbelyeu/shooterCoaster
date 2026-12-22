#!/usr/bin/env node
/**
 * Renders the level select's pictures from the built game: each world's own day ride about 10 s in, with no HUD or gun, to
 * public/worlds/<level id>.webp (#2249).
 *
 *   npm run build && npm run stills                 (cloud sessions: export SC_CHROME first, see docs/COMMANDS.md)
 *   npm run stills -- --only level3,level7          (just those)
 *
 * Options: --seconds 10 (every still at that level time) --url http://localhost:4173 (skip vite preview)
 */
import { arg, launchBrowser, startPreview, stopPreview, waitFrames, webpUnder } from './headless.mjs'
import fs from 'node:fs'
import path from 'node:path'

/** Level time of each still: about 10 s, nudged to where a world's landmark or targets stand in view (level 6 rolls over from 10 to 12 s). */
const SECONDS = 10
const SECONDS_OF = { level1: 11, level2: 11, level6: 6.5, level8: 10.5, level9: 8.5, level10: 11 }
const ONLY = arg('only')?.split(',')
const OUT = 'public/worlds'
/** Shot at twice the size it is kept at, so rails and far props come down smooth. */
const SHOT = { width: 1024, height: 576 }
const STILL = { width: 512, height: 288, maxBytes: 32 * 1024 }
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

async function shootWorld(browser, url, id) {
  const seconds = Number(arg('seconds', SECONDS_OF[id] ?? SECONDS))
  const page = await openGame(browser, url)
  await page.addStyleTag({ content: `body * { visibility: hidden !important; } ${VIEW} { visibility: visible !important; }` })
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
  if (!(await page.evaluate(() => window.__SC_TEST__.hideGun()))) throw new Error(`stills: ${id} has no gun to hide`)
  await waitFrames(page, 3)
  const png = await page.locator(VIEW).screenshot({ timeout: TIMEOUT })
  const shot = await webpUnder(page, png, STILL)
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
  const all = await page.evaluate(() => window.__SC_TEST__.levels().map((l) => l.id))
  await page.close()
  const unknown = ONLY?.filter((id) => !all.includes(id)) ?? []
  if (unknown.length) throw new Error(`stills: no level ${unknown.join(', ')}`)
  fs.mkdirSync(OUT, { recursive: true })
  for (const id of ONLY ?? all) {
    const { webp, quality } = await shootWorld(browser, url, id)
    const file = path.join(OUT, `${id}.webp`)
    fs.writeFileSync(file, webp)
    console.log(`stills: ${file} ${STILL.width}x${STILL.height} q${quality} ${(webp.length / 1024).toFixed(1)} KB`)
  }
  await browser.close()
} finally {
  if (preview) stopPreview(preview.proc)
}
