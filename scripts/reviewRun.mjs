/** Pure rules of the ride review (`rideReview.mjs`) and its table (`reviewTable.mjs`): what a review rides at, where it writes, its sheet's labels. */
import { fileURLToPath } from 'node:url'
import { PLAYER_HITS_PER_SECOND } from '../e2e/pacingMetric.mjs'
import { PHONE_SIZE } from '../e2e/rideFigures.mjs'
import { STEP_LEVELS } from '../e2e/shards.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

export const DESKTOP_SIZE = '960x540'
/** The levels with a turned-over ride (a Night Ride, level 7's Sunrise Ride): the nightly `night` step's. */
export const NIGHT_LEVELS = STEP_LEVELS.night
export const REVIEW_DEFAULTS = { seed: 1337, stepMs: 100, quality: 'low', fired: true, playerHits: PLAYER_HITS_PER_SECOND, capSeconds: 600 }

/** The size a review rides at, from its `--size` (undefined when absent) and `--phone` flags. */
export function reviewSize(size, phone) {
  if (phone && size !== undefined && size !== PHONE_SIZE) throw new Error(`--phone rides at ${PHONE_SIZE}; drop --size ${size}`)
  const wanted = phone ? PHONE_SIZE : (size ?? DESKTOP_SIZE)
  if (!/^[1-9]\d*x[1-9]\d*$/.test(wanted)) throw new Error(`--size ${wanted}: want <width>x<height>`)
  return wanted
}

/** The hits a second a review plays at, from its `--hits` flag (undefined when absent). */
export function reviewHits(hits) {
  const rate = Number(hits ?? REVIEW_DEFAULTS.playerHits)
  if (!(rate > 0 && rate < Infinity)) throw new Error(`--hits ${hits}: want a number of hits a second over 0`)
  return rate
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

/** A review's folder under e2e-results/review/: one per variant, size and rate of hits (#3055), so none overwrites another's. */
export function reviewFolder(level, size, variant = 'day', hits = REVIEW_DEFAULTS.playerHits) {
  const parts = [level]
  if (variant === 'night') parts.push('night')
  if (size !== DESKTOP_SIZE) parts.push(size === PHONE_SIZE ? 'phone' : size)
  if (hits !== REVIEW_DEFAULTS.playerHits) parts.push(`hits${hits}`)
  return parts.join('-')
}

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
