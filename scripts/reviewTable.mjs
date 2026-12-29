#!/usr/bin/env node
/**
 * Every level's ride review, desktop against upright phone (#2288) or, with `--night`, the usual ride against the turned-over one (#2329), in one table.
 *
 *   npm run build && npm run review:table        (cloud sessions: export SC_CHROME first)
 *
 * Rides only the reviews e2e-results/review/ doesn't already hold for this build at its settings, so a run stopped by
 * `timeout` picks up where it was when run again.
 * Options: --hits 1 (a beginner's rides, with a column for how each ends, #3055) --night (the levels with a turned-over ride, on the desktop) --levels level1,level3 --jobs 2 (rides at once, default 1) --no-ride (the table of what is there)
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { arg, startPreview, stopPreview } from './headless.mjs'
import { buildFingerprint } from '../e2e/buildFingerprint.mjs'
import { PHONE_SIZE, figuresTable } from '../e2e/rideFigures.mjs'
import { DESKTOP_SIZE, NIGHT_LEVELS, REVIEW_DEFAULTS, reviewFolder, reviewHits, sameSettings } from './reviewRun.mjs'

const REVIEWS = path.resolve('e2e-results/review')
const NIGHT = process.argv.includes('--night')
const ALL_LEVELS = NIGHT ? NIGHT_LEVELS : Object.keys(JSON.parse(fs.readFileSync(new URL('../budgets.json', import.meta.url), 'utf8')).pacing).filter((k) => !k.startsWith('_'))
const LEVELS = arg('levels')?.split(',') ?? ALL_LEVELS
const unknown = LEVELS.filter((l) => !ALL_LEVELS.includes(l))
if (unknown.length) {
  console.error(`review table: ${NIGHT ? 'no turned-over ride on' : 'unknown level(s)'} ${unknown.join(', ')}`)
  process.exit(2)
}
const HITS = reviewHits(arg('hits'))
const JOBS = Number(arg('jobs', 1))
/** The two rides each cell sets side by side. */
const RUNS = NIGHT
  ? ['day', 'night'].map((variant) => ({ size: DESKTOP_SIZE, variant }))
  : [DESKTOP_SIZE, PHONE_SIZE].map((size) => ({ size, variant: 'day' }))
const build = buildFingerprint(fs.readFileSync('dist/index.html', 'utf8'))

/** The level's review of `run` when it is this build's at `HITS` and the default settings otherwise, else null (as is one from before `thin`, #2518, whose phone was no touch device). */
function review(level, run) {
  const file = path.join(REVIEWS, reviewFolder(level, run.size, run.variant, HITS), 'review.json')
  if (!fs.existsSync(file)) return null
  const report = JSON.parse(fs.readFileSync(file, 'utf8'))
  return report.thin && sameSettings(report, { ...REVIEW_DEFAULTS, playerHits: HITS, ...run, build }) ? report : null
}

const figures = (level, run) => {
  const report = review(level, run)
  return report && { ...report, ...report.pacing }
}

const children = new Set()
function ride({ level, run }, url) {
  return new Promise((resolve) => {
    const started = Date.now()
    const args = ['scripts/rideReview.mjs', '--level', level, '--size', run.size, '--hits', String(HITS), '--url', url, ...(run.variant === 'night' ? ['--night'] : [])]
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    children.add(child)
    let output = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (output += d))
    child.on('close', () => {
      children.delete(child)
      // Not its exit code: a review whose run fails a gate exits 1 with its figures written.
      const ridden = review(level, run) !== null
      console.log(`review table: ${level} at ${run.size}${run.variant === 'night' ? ' by night' : ''} ${ridden ? 'ridden' : 'FAILED'} in ${Math.round((Date.now() - started) / 1000)} s`)
      if (!ridden) {
        console.log(output.trim().split('\n').slice(-10).join('\n'))
        process.exitCode = 1
      }
      resolve()
    })
  })
}

const wanted = LEVELS.flatMap((level) => RUNS.map((run) => ({ level, run })))
const missing = wanted.filter(({ level, run }) => !review(level, run))
if (missing.length && !process.argv.includes('--no-ride')) {
  console.log(`review table: ${missing.length} of ${wanted.length} rides to make`)
  const preview = await startPreview()
  process.once('SIGTERM', () => {
    for (const child of children) child.kill()
    stopPreview(preview.proc)
    process.exit(143)
  })
  const worker = async () => {
    while (missing.length) await ride(missing.shift(), preview.url)
  }
  await Promise.all(Array.from({ length: JOBS }, worker))
  stopPreview(preview.proc)
}
const rate = HITS === REVIEW_DEFAULTS.playerHits ? '' : `, at ${HITS} hits a second`
console.log((NIGHT ? `each cell: day / night, at ${DESKTOP_SIZE}` : `each cell: desktop ${DESKTOP_SIZE} / phone ${PHONE_SIZE}`) + rate)
console.log(figuresTable(LEVELS.map((level) => ({ level, runs: RUNS.map((run) => figures(level, run)) }))))
