/** Pure rules of the ride review (`rideReview.mjs`) and its table (`reviewTable.mjs`): what a review rides at, where it writes, its sheet's labels. */
import { fileURLToPath } from 'node:url'
import { PLAYER_HITS_PER_SECOND } from '../e2e/pacingMetric.mjs'
import { PHONE_SIZE } from '../e2e/rideFigures.mjs'
import { STEP_LEVELS } from '../e2e/shards.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const DESKTOP_SIZE = '960x540'
/** An upright iPad (Air, 10th generation). */
const TABLET_SIZE = '820x1180'
/** What a review rides on; `touch`: as a touch player, `touchFirst()` true (#2518). */
export const DESKTOP = { size: DESKTOP_SIZE, touch: false }
export const PHONE = { size: PHONE_SIZE, touch: true }
export const TABLET = { size: TABLET_SIZE, touch: true }
/** The levels with a turned-over ride (a Night Ride, level 7's Sunrise Ride): the nightly `night` step's. */
export const NIGHT_LEVELS = STEP_LEVELS.night
export const REVIEW_DEFAULTS = { seed: 1337, stepMs: 100, quality: 'low', fired: true, playerHits: PLAYER_HITS_PER_SECOND, capSeconds: 600 }

/**
 * What a review rides on, from its flags. Any `--size` but the phone's rides as a mouse player, the tablet's included.
 * @param {{ size?: string, phone?: boolean, tablet?: boolean }} flags
 */
export function reviewShape({ size, phone, tablet }) {
  if (phone && tablet) throw new Error('--phone and --tablet: want one of them')
  const device = phone ? PHONE : tablet ? TABLET : null
  if (device && size !== undefined && size !== device.size) throw new Error(`--${phone ? 'phone' : 'tablet'} rides at ${device.size}; drop --size ${size}`)
  if (device) return device
  const wanted = size ?? DESKTOP_SIZE
  if (!/^[1-9]\d*x[1-9]\d*$/.test(wanted)) throw new Error(`--size ${wanted}: want <width>x<height>`)
  return { size: wanted, touch: wanted === PHONE_SIZE }
}

/** A shape's name in folders and table headings: its size when it has none. */
function shapeName({ size, touch }) {
  if (size === DESKTOP_SIZE) return 'desktop'
  if (size === PHONE_SIZE) return 'phone'
  return touch && size === TABLET_SIZE ? 'tablet' : size
}

/** The hits a second a review plays at, from its `--hits` flag (undefined when absent). */
export function reviewHits(hits) {
  const rate = Number(hits ?? REVIEW_DEFAULTS.playerHits)
  if (!(rate > 0 && rate < Infinity)) throw new Error(`--hits ${hits}: want a number of hits a second over 0`)
  return rate
}

/** One seed, as the game's `?seed=` reads a number. */
function seedNumber(text, flag) {
  const seed = /^\d+$/.test(text) ? Number(text) : NaN
  if (!(seed < 2 ** 32)) throw new Error(`${flag} ${text}: want whole numbers from 0 to ${2 ** 32 - 1}`)
  return seed
}

/** The seed a review rides on, from its `--seed` flag (undefined when absent). */
export const reviewSeed = (seed) => (seed === undefined ? REVIEW_DEFAULTS.seed : seedNumber(seed, '--seed'))

/**
 * The seeds the table rides each level on, a row each, in the order given.
 * @param {{ seed?: string, seeds?: string }} flags
 */
export function tableSeeds({ seed, seeds }) {
  if (seeds === undefined) return [reviewSeed(seed)]
  if (seed !== undefined) throw new Error('--seed and --seeds: want one of them')
  return [...new Set(seeds.split(',').map((s) => seedNumber(s.trim(), '--seeds')))]
}

/** What `contents`, a line of TypeScript, exports from the game's own modules. */
async function gameModule(contents) {
  const { build } = await import('esbuild')
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: ROOT, loader: 'ts' },
    bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': `${ROOT}src` }, logLevel: 'error',
  })
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
}

/** The Daily Run of a UTC day (#2618): the world, seed and house rule every player gets; no rule before `RULES_FROM`. */
export async function dailyRide(dateKey) {
  const time = Date.parse(dateKey)
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== dateKey) throw new Error(`--daily ${dateKey}: want a UTC day, YYYY-MM-DD`)
  const { dailyLevel, dailySeed, dailyRule } = await gameModule("export { dailyLevel, dailySeed } from '@/levels/daily'; export { dailyRule } from '@/levels/dailyRules'")
  return { dateKey, level: dailyLevel(dateKey), seed: dailySeed(dateKey), rule: dailyRule(dateKey) ?? null }
}

/** A house rule, the Daily Run's (#2417) or a dare (#2566), by its id, read from `src/levels/dailyRules.ts`. */
export async function dailyRule(id) {
  const { DAILY_RULES, DARE_RULES } = await gameModule("export { DAILY_RULES, DARE_RULES } from '@/levels/dailyRules'")
  const rules = [...DAILY_RULES, ...DARE_RULES]
  const rule = rules.find((r) => r.id === id)
  if (!rule) throw new Error(`--rule ${id}: want one of ${rules.map((r) => r.id).join(', ')}`)
  return rule
}

/** The ride variant a review plays, from its `--night` flag. */
export function reviewVariant(level, night) {
  if (night && !NIGHT_LEVELS.includes(level)) throw new Error(`--night: ${level} has no turned-over ride (${NIGHT_LEVELS.join(', ')} have one)`)
  return night ? 'night' : 'day'
}

/** A review's folder under e2e-results/review/: one per variant, shape, rate of hits (#3055) and seed (#3153), so none overwrites another's. */
export function reviewFolder(level, shape, variant = 'day', hits = REVIEW_DEFAULTS.playerHits, seed = REVIEW_DEFAULTS.seed) {
  const parts = [level]
  if (variant === 'night') parts.push('night')
  if (shape.size !== DESKTOP_SIZE) parts.push(shapeName(shape))
  if (hits !== REVIEW_DEFAULTS.playerHits) parts.push(`hits${hits}`)
  if (seed !== REVIEW_DEFAULTS.seed) parts.push(`seed${seed}`)
  return parts.join('-')
}

/**
 * The two rides each cell of the table sets side by side, and what its heading calls them.
 * @param {{ night?: boolean, phone?: boolean, tablet?: boolean }} flags
 */
export function tableRuns({ night, phone, tablet }) {
  const shape = reviewShape({ phone, tablet })
  if (night) {
    const on = shape.size === DESKTOP_SIZE ? '' : ` (${shapeName(shape)})`
    return { runs: ['day', 'night'].map((variant) => ({ ...shape, variant })), heading: `day / night, at ${shape.size}${on}` }
  }
  const shapes = tablet ? [PHONE, TABLET] : [DESKTOP, PHONE]
  return { runs: shapes.map((s) => ({ ...s, variant: 'day' })), heading: shapes.map((s) => `${shapeName(s)} ${s.size}`).join(' / ') }
}

/** The ride review's flags for one of the table's runs. */
export function rideFlags({ size, touch, variant, seed }) {
  return ['--seed', String(seed), ...(touch && size === TABLET_SIZE ? ['--tablet'] : ['--size', size]), ...(variant === 'night' ? ['--night'] : [])]
}

/** Whether a ride ended because its time ran out or it was told to stop (`launchBrowser`'s exit codes). */
export const wasStopped = (code, signal) => code === 124 || code === 143 || signal === 'SIGTERM'

/** Whether a review.json was ridden with these settings; the table reuses it then instead of riding again. */
export function sameSettings(report, settings) {
  return Object.entries(settings).every(([k, v]) => JSON.stringify(report[k]) === JSON.stringify(v))
}

/**
 * A frame label's lines: broken between `parts` first, and between words only inside a part too wide for a line of its own.
 * Self-contained: the review sends its source into its label page, where `fits` measures the label's own font.
 * @param {string[]} parts
 * @param {(line: string) => boolean} fits
 */
export function wrapLabel(parts, fits) {
  const lines = []
  let line = ''
  for (const part of parts) {
    if (line && fits(`${line} · ${part}`)) {
      line += ` · ${part}`
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const word of part.split(' ')) {
      if (line && !fits(`${line} ${word}`)) {
        lines.push(line)
        line = word
      } else line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines
}

/** The px a frame's label takes under it: two lines of 18 px in a wide frame, five in a narrow one. */
export const stripHeight = (width) => (width >= 800 ? 2 : 5) * 18 + 8

/** Contact sheet columns: five for landscape frames; upright ones as many as keep the sheet about square, so its labels stay legible. */
export function sheetColumns(frames, width, height) {
  return width >= height ? 5 : Math.ceil(Math.sqrt((frames * height) / width))
}
