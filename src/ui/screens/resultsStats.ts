/** Pure numbers and lines behind the results board (no React / DOM, unit-tested). */
import type { BossHud, RunMode } from '@/types/game'
import { countsForCampaign } from '@/store/useGameStore'
import type { SfxEngine } from '@/audio/sfx'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { milestoneAt } from '@/combat/comboMilestones'
import type { NextStar } from '@/levels/scoring'
import { starPrize, type PrizeKind } from './prizeShelf'
import { fmt } from '@/ui/fmt'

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
): RunMoment | null {
  const { score, stars, previousBest, previousStars, apart } = run
  if (!apart && stars >= 3 && previousStars < 3)
    return { kind: 'firstThree', title: 'Plush won!', line: 'First three stars here', cue: 'bossDefeat', prize: starPrize(3) }
  if (!apart && stars >= 1 && previousStars < 1)
    return { kind: 'firstStar', title: 'Pennant won!', line: 'Your first star here', cue: 'pickup', prize: starPrize(1) }
  if (previousBest > 0 && isNewRecord(score, previousBest))
    return { kind: 'newBest', title: 'New best!', line: `${fmt(Math.round(score - previousBest))} over your old one`, cue: 'pickup' }
  return null
}

export function dareLine(score: number, beat: number): string {
  const over = score - beat
  if (over > 0) return `Dare won! You beat ${fmt(beat)} by ${fmt(over)}.`
  if (over === 0) return `A dead heat at ${fmt(beat)}. One more duck would do it.`
  return `${fmt(beat)} still stands. You were ${fmt(-over)} short.`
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
  /** Whole seconds, as the timer counted them. */
  secondsLeft: number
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
  const seconds = run.secondsLeft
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
export function nextStarLine(next: NextStar | null, medalLine: string | null = null): string {
  if (!next) return medalLine ?? 'All three stars. Take a bow.'
  return `${fmt(next.points)} more for the ${ORDINAL[next.stars - 1]} star`
}

export interface AdviceRun {
  score: number
  hits: number
  shotsFired: number
  bestCombo: number
  /** The boss that came and wasn't beaten, or null. */
  bossLeft: Omit<BossHud, 'defeated'> | null
}

/** The next star is out of sight: the line says how to get there, not how far it is (#2969). */
const FAR_TIMES_SCORE = 2
/** Under this share of shots on target, missing is what cost the run. */
const WILD_PERCENT = 30
/** With this share of its hp or less left, the boss is the thing to come back for (#3360). */
const CLOSE_SHARE = 0.25
const FEW_HITS = ['', 'One more hit', 'Two more hits', 'Three more hits', 'Four more hits', 'Five more hits']

/** Counted in hits, or as a share when they are many or the last one was soaked up by the scorpion's furrow (under 1 hp), as the next may not be. */
function closeBossLine({ name, hp, maxHp, harm }: NonNullable<AdviceRun['bossLeft']>): string | null {
  const total = (sum: number, h: number) => sum + Math.max(0, h)
  const share = hp.reduce(total, 0) / maxHp.reduce(total, 0)
  if (share > CLOSE_SHARE) return null
  const few = harm < 1 ? undefined : FEW_HITS[hp.reduce((sum, h) => sum + Math.ceil(Math.max(0, h) / harm), 0)]
  return few ? `${few} and ${name.replace(/^The /, 'the ')} was yours.` : `${name} got away with just ${Math.max(1, Math.round(share * 100))}% left.`
}

/** The one thing to try next, and the two stat lines behind it, which a save's first results show alone. */
export interface Advice {
  text: string
  stats: readonly [RunLine['stat'], RunLine['stat']]
}

/**
 * What held the run back, first match first: with the next star far off, shots missed, then the chain broken early; the boss
 * nearly beaten; far off still, the boss left standing, else the chain not held; with the next star near, its price.
 */
export function runAdvice(run: AdviceRun, next: NextStar | null, medalLine: string | null = null): Advice {
  const top = COMBO_TIERS[TOP_TIER]
  const far = next !== null && next.points > FAR_TIMES_SCORE * run.score
  if (far) {
    const pct = accuracyPercent(run.hits, run.shotsFired)
    if (pct === null || pct < WILD_PERCENT)
      return {
        text: `${pct === null ? 'You never fired' : `Only ${pct}% of your shots hit`}. Land one every ${COMBO_TIERS[0].windowS} seconds and the chain builds.`,
        stats: ['hits', 'accuracy'],
      }
    if (run.bestCombo < top.minCount)
      return {
        text: `${run.bestCombo > 1 ? `Your best chain was ${run.bestCombo}` : 'You never got a chain going'}. Chain ${top.minCount} and every hit pays ${top.multiplier} times over.`,
        stats: ['hits', 'combo'],
      }
  }
  const close = run.bossLeft && closeBossLine(run.bossLeft)
  if (close) return { text: close, stats: ['hits', 'accuracy'] }
  if (far) {
    if (run.bossLeft) return { text: `${run.bossLeft.name} got away. Save your best aim for its weak points.`, stats: ['hits', 'accuracy'] }
    return { text: `Your best chain was ${run.bestCombo}. Hold it longer: past ${top.minCount} every hit pays ${top.multiplier} times over.`, stats: ['hits', 'combo'] }
  }
  return { text: nextStarLine(next, medalLine), stats: ['hits', 'combo'] }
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
