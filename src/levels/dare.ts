/** A shared score's link, read back (#2559): `?dare=<level>.<score>.<seed>`, then `.n` for a Night Ride or `.<UTC day>` for a Daily Run (`r` after it: the day had a house rule). `ui/share.ts` `dareToken` writes it. */
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'
import { dailyKey, dailyLevel, dailySeed } from './daily'

export interface Dare {
  levelId: string
  /** The score to beat; 0 is none (a ride under a called house rule). */
  score: number
  seed: number
  night: boolean
  /** The Daily Run's UTC day, null for any other ride. */
  dateKey: string | null
  /** That day had a house rule, so its score means nothing on another day's plain ride. */
  ruled: boolean
}

const TOKEN = /^(level\d+)\.(\d{1,7})\.(\d{1,10})(?:\.(?:(n)|(\d{4}-\d\d-\d\d)(r?)))?$/

/** The page's dare; null for none, or for a link that is edited or broken: anyone can write one. */
export function dareFromQuery(search: string): Dare | null {
  const m = TOKEN.exec(new URLSearchParams(search).get('dare') ?? '')
  if (!m) return null
  const [, levelId, scoreText, seedText, night, dateKey = null, ruled] = m
  const score = Number(scoreText)
  const seed = Number(seedText)
  const limits = LEVEL_LIMITS[levelId]
  if (!limits || score > limits.maxScore || seed > 0xffffffff) return null
  if (dateKey && (dateKey < '1970-01-01' || levelId !== dailyLevel(dateKey) || seed !== dailySeed(dateKey))) return null
  return { levelId, score, seed, night: !!night, dateKey, ruled: !!ruled }
}

/** What the dare is now: that day's Daily Run while the day lasts, afterwards a plain ride of it, without the score its rule made. */
export function dareNow({ dateKey, ruled, score }: Dare, now = new Date()): { daily: boolean; beat: number } {
  const daily = dateKey === dailyKey(now)
  return { daily, beat: ruled && !daily ? 0 : score }
}
