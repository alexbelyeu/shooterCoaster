/** Pure numbers and lines behind the results board (no React / DOM, unit-tested). */
import type { RunMode } from '@/types/game'
import { countsForCampaign } from '@/store/useGameStore'
import type { SfxEngine } from '@/audio/sfx'
import { milestoneAt } from '@/combat/comboMilestones'
import { starPrize, type PrizeKind } from './prizeShelf'

export function accuracyPercent(hits: number, shotsFired: number): number | null {
  if (!(shotsFired > 0)) return null
  return Math.round(Math.min(1, Math.max(0, hits / shotsFired)) * 100)
}

export function formatAccuracy(hits: number, shotsFired: number): string {
  const pct = accuracyPercent(hits, shotsFired)
  return pct === null ? '—' : `${pct}%`
}

/** `×14`, the HUD's multiplier sign, or a dash for a run without a combo: the results line and the score card both say it so. */
export function formatBestCombo(bestCombo: number): string {
  return bestCombo > 0 ? `×${bestCombo}` : '—'
}

/** "Best combo ×87, the 75 call": short enough for one line on a 360 px phone. */
function bestComboLine(bestCombo: number): string {
  if (!(bestCombo > 0)) return 'No combo this time'
  const milestone = milestoneAt(bestCombo)
  return `Best combo ${formatBestCombo(bestCombo)}${milestone > 0 ? `, the ${milestone} call` : ''}`
}

export function isNewRecord(score: number, previousBest: number): boolean {
  return score > 0 && score > previousBest
}

export interface RunMoment {
  kind: 'firstThree' | 'firstStar' | 'newBest'
  title: string
  line: string
  /** Never the wave tell or the FRENZY sting: some worlds, like the mine, voice those as warnings. */
  cue: keyof Pick<SfxEngine, 'bossDefeat' | 'pickup'>
  prize?: PrizeKind
}

/**
 * The run's one lead moment (#2250) against the progress saved before it: the world's first 3★, then its first star, then
 * a new best. A first run has no best to beat, and a run `apart` from the campaign (a Daily Run, a called house rule, a dare's guest ride) wins no star of it.
 */
export function runMoment(
  run: { score: number; stars: number; previousBest: number; previousStars: number; apart: boolean },
  format: (n: number) => string,
): RunMoment | null {
  const { score, stars, previousBest, previousStars, apart } = run
  if (!apart && stars >= 3 && previousStars < 3)
    return { kind: 'firstThree', title: 'Plush won!', line: 'First three stars here', cue: 'bossDefeat', prize: starPrize(3) }
  if (!apart && stars >= 1 && previousStars < 1)
    return { kind: 'firstStar', title: 'Pennant won!', line: 'Your first star here', cue: 'pickup', prize: starPrize(1) }
  if (previousBest > 0 && isNewRecord(score, previousBest))
    return { kind: 'newBest', title: 'New best!', line: `${format(Math.round(score - previousBest))} over your old one`, cue: 'pickup' }
  return null
}

export function dareLine(score: number, beat: number, format: (n: number) => string): string {
  const over = score - beat
  if (over > 0) return `Dare won! You beat ${format(beat)} by ${format(over)}.`
  if (over === 0) return `A dead heat at ${format(beat)}. One more duck would do it.`
  return `${format(beat)} still stands. You were ${format(-over)} short.`
}

/** Where a finished run may be written beside its mode's own best: the level's local ghost (a new best's alone) and board, and the world board. */
export function runWrites(mode: RunMode, record: boolean): { ghost: boolean; board: boolean; world: boolean } {
  const campaign = countsForCampaign(mode)
  return { ghost: campaign && record, board: campaign, world: campaign || mode.mode === 'daily' }
}

export interface RunLineInput {
  /** The store's `targetsHit`, never `kills` (#1745). */
  targetsHit: number
  totalEnemies: number
  hits: number
  shotsFired: number
  bestCombo: number
  /** Trick shots called (#2459). */
  tricks: number
  timeRemaining: number
  /** The level second a One Chain ride (#2566) lost its chain, or null. */
  chainLostAt: number | null
  /** The level's bystanders (#518): their plural noun, how many rode along and how many were hit; null without any. */
  bystanders: { noun: string; total: number; hit: number } | null
}

/** One stat line on the board: `stat` is its `data-stat` hook (the smoke reads it), `text` the showman's line. */
export interface RunLine {
  stat: 'hits' | 'accuracy' | 'combo' | 'tricks' | 'spared' | 'time'
  text: string
}

/** How long a One Chain ride (#2566) lasted: to the level second `lostAt` its chain went (never under 2: a ×2 chain takes that long to lapse), or null for the whole ride. */
export function chainLine(lostAt: number | null): string {
  return lostAt === null ? 'You rode it to the end of the line.' : `You lasted ${Math.floor(lostAt)} seconds before the chain dropped.`
}

/** The run as plain lines in the showman's voice (docs/art/PERSONALITY.md "Voice"): "12 of 86 hit", "Best combo ×3". */
export function runLines(run: RunLineInput): RunLine[] {
  const pct = accuracyPercent(run.hits, run.shotsFired)
  const seconds = Math.max(0, Math.ceil(run.timeRemaining - 1e-6))
  const lines: RunLine[] = [
    { stat: 'hits', text: `${run.targetsHit} of ${run.totalEnemies} hit` },
    { stat: 'accuracy', text: pct === null ? 'Not a shot fired' : `${pct}% of shots on target` },
    { stat: 'combo', text: bestComboLine(run.bestCombo) },
  ]
  if (run.tricks > 0) lines.push({ stat: 'tricks', text: `${run.tricks} trick ${run.tricks === 1 ? 'shot' : 'shots'} called` })
  const b = run.bystanders
  if (b && b.total > 0) lines.push({ stat: 'spared', text: `${Math.max(0, b.total - b.hit)} of ${b.total} ${b.noun} spared` })
  // Nothing to spare on a ride its lost chain ended: `chainLine` says how long it lasted.
  if (run.chainLostAt === null) lines.push({
    stat: 'time',
    text: seconds === 0 ? 'Down to the wire' : `${seconds} ${seconds === 1 ? 'second' : 'seconds'} to spare`,
  })
  return lines
}

const ORDINAL = ['first', 'second', 'third']

/** The line under the score: what the next star costs, then the medal to go for (`nextMedalLine`), or a bow with nothing left to win. */
export function nextStarLine(next: { stars: number; points: number } | null, format: (n: number) => string, medalLine: string | null = null): string {
  if (!next) return medalLine ?? 'All three stars. Take a bow.'
  return `${format(next.points)} more for the ${ORDINAL[next.stars - 1]} star`
}

/**
 * A ticket counter's wheels at value `v` (fractional while it rolls), lowest digit last: each wheel's position in
 * 0..10 (10 is the 0 after 9). The lowest wheel turns with the value; a higher one turns only while every wheel below
 * it rolls from 9 to 0, like the real thing.
 */
export function counterWheels(v: number, digits: number, out: number[] = []): number[] {
  out.length = digits
  const value = Math.max(0, v)
  for (let k = 0; k < digits; k++) {
    const place = 10 ** k
    const rest = value % place
    const rolling = Math.max(0, rest - (place - 1))
    out[digits - 1 - k] = (Math.floor(value / place) % 10) + rolling
  }
  return out
}

/** Percent positions round a rectangle, clockwise from its top-left corner: `top` bulbs on top and bottom, `side` on each side between. */
export function bulbRing(top: number, side: number): { x: number; y: number }[] {
  const ring: { x: number; y: number }[] = []
  const along = (i: number, n: number) => (n > 1 ? (i / (n - 1)) * 100 : 50)
  const down = (j: number) => ((j + 1) / (side + 1)) * 100
  for (let i = 0; i < top; i++) ring.push({ x: along(i, top), y: 0 })
  for (let j = 0; j < side; j++) ring.push({ x: 100, y: down(j) })
  for (let i = top - 1; i >= 0; i--) ring.push({ x: along(i, top), y: 100 })
  for (let j = side - 1; j >= 0; j--) ring.push({ x: 0, y: down(j) })
  return ring
}

/** Which star (0..2) a bulb holds lit for: the ring in three equal runs. */
export function bulbStar(index: number, count: number): number {
  return Math.min(2, Math.floor((index * 3) / count))
}
