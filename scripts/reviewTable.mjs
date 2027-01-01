#!/usr/bin/env node
/**
 * Every level's ride review in one table: desktop against upright phone (#2288), with `--tablet` phone against upright iPad (#3100),
 * with `--phone-side` the phone upright against held sideways (#3304), with `--phone-browser` or `--phone-browser-side` the phone
 * full screen against in Safari, held the same way (#3326), or with `--night` the usual ride against the turned-over one (#2329),
 * on the desktop or on the touch shape named with it.
 *
 *   npm run build && npm run review:table        (cloud sessions: export SC_CHROME first)
 *
 * `--seed 42` rides them all on another seed; `--seeds 1337,1,7,42` prints a row a seed for each level, the worst of each figure marked (#3153).
 *
 * Rides only the reviews e2e-results/review/ doesn't already hold for this build at its settings, so a run stopped by
 * `timeout` picks up where it was when run again.
 * Options: --hits 1 (a beginner's rides, with a column for how each ends, #3055) --night (the levels with a turned-over ride) --phone --phone-side --phone-browser --phone-browser-side --tablet --levels level1,level3 --seed 42 --seeds 1337,1,7,42 --jobs 2 (rides at once, default 1) --no-ride (the table of what is there)
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { arg, startPreview, stopPreview } from './headless.mjs'
import { buildFingerprint } from '../e2e/buildFingerprint.mjs'
import { figuresTable } from '../e2e/rideFigures.mjs'
import { NIGHT_LEVELS, REVIEW_DEFAULTS, deviceFlag, reviewFolder, reviewHits, rideFlags, sameSettings, tableRuns, tableSeeds, wasStopped } from './reviewRun.mjs'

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
const SEEDS = tableSeeds({ seed: arg('seed'), seeds: arg('seeds') })
const RESUME = 'review table: run it again to ride what is left'
const JOBS = Number(arg('jobs', 1))
/** The two rides each cell sets side by side. */
const { runs: RUNS, heading } = tableRuns({ night: NIGHT, device: deviceFlag(process.argv) })
const build = buildFingerprint(fs.readFileSync('dist/index.html', 'utf8'))

/** The level's review of `run` when it is this build's at `HITS` and the default settings otherwise, else null (as is one from before `golden` and `champion`, #3153). */
function review(level, run) {
  const file = path.join(REVIEWS, reviewFolder(level, run, run.variant, HITS, run.seed), 'review.json')
  if (!fs.existsSync(file)) return null
  const report = JSON.parse(fs.readFileSync(file, 'utf8'))
  return 'champion' in report && sameSettings(report, { ...REVIEW_DEFAULTS, playerHits: HITS, ...run, build }) ? report : null
}

const figures = (level, run) => {
  const report = review(level, run)
  return report && { ...report, ...report.pacing }
}

/** The rides under way: each one's process, and `stopped`, its line in the log when it is cut off. */
const riding = new Map()
function ride({ level, run }, url) {
  return new Promise((resolve) => {
    const started = Date.now()
    const name = `${level} at ${run.size}${run.variant === 'night' ? ' by night' : ''}${run.seed === REVIEW_DEFAULTS.seed ? '' : ` on seed ${run.seed}`}`
    const seconds = () => Math.round((Date.now() - started) / 1000)
    const args = ['scripts/rideReview.mjs', '--level', level, '--hits', String(HITS), '--url', url, ...rideFlags(run)]
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    riding.set(child, () => console.log(`review table: ${name} STOPPED after ${seconds()} s, not a crash: the turn's 270 s cap ran out (or the table was killed)`))
    let output = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (output += d))
    child.on('close', (code, signal) => {
      const stopped = riding.get(child)
      riding.delete(child)
      // Not its exit code: a review whose run fails a gate exits 1 with its figures written.
      const ridden = review(level, run) !== null
      if (!ridden && wasStopped(code, signal)) {
        stopped()
        // The other rides have no time left either.
        missing.length = 0
        process.exitCode = 124
        return resolve()
      }
      console.log(`review table: ${name} ${ridden ? 'ridden' : 'FAILED'} in ${seconds()} s`)
      if (!ridden) {
        console.log(output.trim().split('\n').slice(-10).join('\n'))
        process.exitCode = 1
      }
      resolve()
    })
  })
}

const rows = LEVELS.flatMap((level) => SEEDS.map((seed) => ({ level, seed, runs: RUNS.map((run) => ({ ...run, seed })) })))
const wanted = rows.flatMap(({ level, runs }) => runs.map((run) => ({ level, run })))
const missing = wanted.filter(({ level, run }) => !review(level, run))
if (missing.length && !process.argv.includes('--no-ride')) {
  console.log(`review table: ${missing.length} of ${wanted.length} rides to make`)
  const preview = await startPreview()
  process.once('SIGTERM', () => {
    for (const [child, stopped] of riding) {
      stopped()
      child.kill()
    }
    console.log(RESUME)
    stopPreview(preview.proc)
    process.exit(143)
  })
  const worker = async () => {
    while (missing.length) await ride(missing.shift(), preview.url)
  }
  await Promise.all(Array.from({ length: JOBS }, worker))
  stopPreview(preview.proc)
  if (process.exitCode === 124) console.log(RESUME)
}
const rate = HITS === REVIEW_DEFAULTS.playerHits ? '' : `, at ${HITS} hits a second`
const several = SEEDS.length > 1
const on = several ? `; * the worst of the level's seeds, each side of a cell judged on its own` : SEEDS[0] === REVIEW_DEFAULTS.seed ? '' : `, on seed ${SEEDS[0]}`
console.log(`each cell: ${heading}${rate}${on}`)
console.log(figuresTable(rows.map(({ level, seed, runs }) => ({ level, ...(several && { seed }), runs: runs.map((run) => figures(level, run)) }))))
