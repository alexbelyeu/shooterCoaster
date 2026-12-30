/** The smoke's shared arguments, plan and limits, read once; step modules import them from here (an argument only one step uses is read in its module). */
import fs from 'node:fs'
import path from 'node:path'
import { arg } from '../scripts/headless.mjs'
import { planRun } from './shards.mjs'
import { PHONE_SIZE } from './rideFigures.mjs'

export const SECONDS = Number(arg('seconds', 10))
export const OUT = path.resolve(arg('out', 'e2e-results'))
export const MIN_FRAMES = Number(arg('min-frames', 10))
// 2-core SwiftShader can drop under 1 fps: a loop is stalled only if MIN_FRAMES miss this deadline.
export const FRAME_DEADLINE_MS = SECONDS * 4000
// SwiftShader on a shared 2-core box can take >30s (Playwright's default) to produce
// a frame for the heavier biomes; a slow screenshot is not a game bug.
export const SHOT_TIMEOUT = Number(arg('shot-timeout', 120000))
export const COMBAT_SECONDS = Number(arg('combat-seconds', 4))
export const COMBAT_MIN_FRAMES = Number(arg('combat-min-frames', 4))
// The ride reaches SECONDS of level time in MIN_FRAMES settled steps (`settledSteps.mjs`, #471), the same moment of a
// level on any runner; combat caps level time per frame (`timerStepMax`, #305) at 0.25 s, so it never runs on into a boss
// (level3's Kraken is due at 40 s). Faster frames pass through unchanged.
export const RIDE_STEP = SECONDS / MIN_FRAMES
export const COMBAT_STEP_MAX = 0.25
// Seconds of ride per second of level time during the ride (`rideRate`). The game rides at most 3/60 s a frame, so on
// software GL the ride depended on the frame count; 0.14 is CI's (~2.8 fps × 0.05 s), where the budgets were calibrated.
export const RIDE_RATE = Number(arg('ride-rate', 0.14))
// Fixed run seed (enemy spawns) so screenshots are comparable run to run.
export const SEED = Number(arg('seed', 1337))
// --level-chunk-delay <ms>: every page gets the lazy level chunk (and the medals chunk, #1201) this late, the slow runner of #464; every step must pass with it.
export const LEVEL_CHUNK_DELAY_MS = Number(arg('level-chunk-delay', 0))
export const DIST = arg('dist', 'dist')
// --daily-date <YYYY-MM-DD>: every page's clock reads that UTC day (at the same time of day, still running), so the Daily
// card and step play that day's world: `--daily-date 2027-01-10 --steps levelSelect,daily` is the last world's daily (#2125).
const DAILY_DATE = arg('daily-date')
export const DATE_SHIFT_MS = DAILY_DATE ? Date.parse(`${DAILY_DATE}T00:00:00Z`) - Math.floor(Date.now() / 86_400_000) * 86_400_000 : 0
if (Number.isNaN(DATE_SHIFT_MS)) throw new Error(`--daily-date ${DAILY_DATE}: expected YYYY-MM-DD`)
// Level the speed check rides (default: the first level in the run), e.g. a water level for the streaks over the sea.
export const SPEED_LEVEL = arg('speed-level')
// Path the build is served under: '/' for the site, a sub-path for the portal zip.
export const BASE_PATH = `/${arg('base', '/').replace(/^\/+|\/+$/g, '')}`.replace(/\/$/, '')
export let PLAN
try {
  PLAN = planRun({ shard: arg('shard'), nightlyPart: arg('nightly-part'), steps: arg('steps'), levels: arg('levels'), mobile: arg('mobile') !== undefined, skipDesktop: arg('skip-desktop') !== undefined, phone: arg('phone') !== undefined })
} catch (e) {
  console.error(`smoke: ${e.message}`)
  process.exit(2)
}
export const has = (step) => PLAN.steps.has(step)
export const PLAN_SIZE = PLAN.phone ? PHONE_SIZE : '1280x720'
const [PLAN_WIDTH, PLAN_HEIGHT] = PLAN_SIZE.split('x').map(Number)
export const PLAN_VIEWPORT = { width: PLAN_WIDTH, height: PLAN_HEIGHT }
// --cpu-throttle <rate> (or the nightly `slow` part): the ride step on a slow machine (#536), CDP's CPU throttling for the ride (the boss step runs whole under it, #2241);
// records its longest frame and its frames of 100 ms or more per level, from the end of the warm-up (#541), into throttle.json (#539).
export const CPU_THROTTLE = Number(arg('cpu-throttle', PLAN.cpuThrottle ?? 1))
// --frame-ms <ms>: every page draws no more than one frame every `ms`, on any step, to reproduce a slow runner's red (`slowFrames.mjs`, #3069).
export const FRAME_MS = Number(arg('frame-ms', 0))
// --gate-programs (or a nightly part with `gatePrograms`: `slow`, `pacing`, #539): a level whose run compiled a shader
// after its warm-up fails (`programGateProblem`). Otherwise the count is reported only.
export const GATE_PROGRAMS = arg('gate-programs') !== undefined || !!PLAN.gatePrograms
// The nightly `slow` part (`gateLongFrames`, #848): a level whose throttled ride is over its budgets.json `throttle`
// ceiling on its longest frame fails (`throttleGateProblem`). Anywhere else the numbers are reported only.
export const GATE_LONG_FRAMES = !!PLAN.gateLongFrames
fs.mkdirSync(OUT, { recursive: true })

/** Px an enemy must reach to count as readable (MIN_ENEMY_PX in enemyReadability.ts). */
export const READABLE_PX = 12
export const MIN_READABLE = 2

export const BUDGETS = JSON.parse(fs.readFileSync(new URL('../budgets.json', import.meta.url), 'utf8'))
export const PERF_GATE = !arg('no-perf-gate')
