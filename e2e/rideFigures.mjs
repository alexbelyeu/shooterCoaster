/** The ride figures an upright phone is judged on (#2288), the same for the nightly's phone report and the review's desktop / phone table. */
import { devices } from 'playwright'
import { coverCell } from '../scripts/creatureCover.mjs'

/** The phone with the game full screen, as an installed app has it. */
export const PHONE_SIZE = '390x844'
/** The same phone in Safari, whose bars take the rest (#3326): what someone who opens a link gets, upright and sideways. */
export const BROWSER_PHONE = devices['iPhone 13'].viewport
export const BROWSER_PHONE_SIDE = devices['iPhone 13 landscape'].viewport

/**
 * The boss's open weak points and how near the view's centre the nearest on screen is (NDC, the larger axis; null when none is),
 * for `bossAim` (#1749).
 * @param {{ id: string, open: boolean, onScreen: boolean, ndcX: number, ndcY: number }[]} exposed
 */
export function bossAimSample(exposed) {
  const open = exposed.filter((e) => e.open)
  const off = open.filter((e) => e.onScreen).map((e) => Math.max(Math.abs(e.ndcX), Math.abs(e.ndcY)))
  return { bossOpen: open.map((e) => e.id).join(','), bossCentre: off.length ? Math.min(1, ...off) : null }
}

const percent = (share) => `${(share * 100).toFixed(0)}%`
const stillCell = (still) => (still ? `${still.seconds.toFixed(1)} s` : 'none')
const stillSeconds = (still) => still?.seconds ?? 0

/** Each column: its name, a run's cell, and how bad that figure is (higher is worse, null when there is nothing to judge). */
const COLUMNS = [
  ['nothing shootable', (r) => percent(r.noTargetShare), (r) => r.noTargetShare],
  ['longest gap', (r) => `${r.longestGapSeconds.toFixed(1)} s`, (r) => r.longestGapSeconds],
  ['killed', (r) => percent(r.challenge.killShare), (r) => -r.challenge.killShare],
  ['central boss windows', (r) => (r.bossAim ? `${r.bossAim.mostlyCentral} of ${r.bossAim.windows.length}` : 'no fight'),
    (r) => (r.bossAim ? -r.bossAim.mostlyCentral / Math.max(1, r.bossAim.windows.length) : Infinity)],
  ['chain losses', (r) => `${r.chainLosses.length}`, (r) => r.chainLosses.length],
]

/** The review's own (#2418, #2518, #3153), left out of a table no run of which measured them (the nightly's phone report). */
const REVIEW_COLUMNS = [
  ['≤1 target before the boss', (r) => (r.thin.shareBeforeBoss === null ? 'no ride' : percent(r.thin.shareBeforeBoss)), (r) => r.thin.shareBeforeBoss],
  ['same picture', (r) => stillCell(r.still.ride), (r) => stillSeconds(r.still.ride)],
  ['in the fight', (r) => stillCell(r.still.fight), (r) => stillSeconds(r.still.fight)],
  ['fight with ≤1 target', (r) => (r.still.fightThinShare === null ? 'no fight' : percent(r.still.fightThinShare)), (r) => r.still.fightThinShare],
  ['one enemy covers', (r) => coverCell(r.cover), (r) => r.cover.enemies.largest?.share ?? 0],
  ['golden target', (r) => (r.golden ? `${r.golden.total.toFixed(1)} s` : 'not out'), (r) => (r.golden ? -r.golden.total : Infinity)],
  ['champion', (r) => championCell(r.champion), (r) => r.champion && (r.champion.beatenAfter === null ? 1 + r.champion.left : 0)],
]

function championCell(champion) {
  if (!champion) return 'none'
  return champion.beatenAfter === null ? `away, ${percent(champion.left)} left` : 'beaten'
}

function endingCell({ emptySeconds, boss, bossFramed, chainsLost }) {
  const stands = { none: 'no boss', active: bossFramed ? 'boss in' : 'boss OUT' }[boss] ?? 'boss beaten'
  return `${emptySeconds.toFixed(1)} s, ${stands}, ${chainsLost} lost`
}

/** A weak player's own (#3055): the last 8 s with nothing to shoot, the boss as the ride stops, chains lost in its fight. */
const ENDING_COLUMN = ['ending: empty, boss, chains', (r) => (r.ending ? endingCell(r.ending) : 'not measured'), (r) => r.ending?.emptySeconds ?? null]

/** How the worst of one figure over a level's seeds reads; nothing where no seed is worse than another, or they all read the same. */
function worstCells(runs, cell, badness) {
  const judged = runs.filter((r) => r && badness(r) !== null)
  const worst = Math.max(...judged.map(badness))
  const cells = new Set(judged.filter((r) => badness(r) === worst).map(cell))
  return judged.every((r) => cells.has(cell(r))) ? new Set() : cells
}

/**
 * A row a level, or a row a seed for each level when the rows have a `seed`; a cell holds each of its `runs`' figure, ` / ` between, `-` for a run not made.
 * Where a level has several rows, `*` marks the worst of each figure among them, each place in a cell on its own (#3153).
 * A run: `pacingMetrics`' figures with its `challenge`, `bossAim` (null when the boss never fought), `chainLosses` and, from a review, `still` (`stillMetrics`), `thin` (`thinMetrics`), `cover` (`coverMetrics`), `golden` (`goldenSight`), `champion` (`championFight`) and, below the default rate, `ending` (`rideEnding`).
 * @param {{ level: string, seed?: number, runs: ({ noTargetShare: number, longestGapSeconds: number, challenge: { killShare: number }, bossAim: { mostlyCentral: number, windows: object[] } | null, chainLosses: object[], still?: { ride: { seconds: number } | null, fight: { seconds: number } | null, fightThinShare: number | null }, thin?: { shareBeforeBoss: number | null }, cover?: { enemies: { largest: { type: string, share: number } | null } }, golden?: { total: number } | null, champion?: { beatenAfter: number | null, left: number } | null, ending?: { emptySeconds: number, boss: string, bossFramed: boolean, chainsLost: number } | null } | null)[] }[]} rows
 */
export function figuresTable(rows) {
  const measured = (figure) => rows.some(({ runs }) => runs.some((r) => r?.[figure]))
  const columns = [...COLUMNS, ...(measured('still') ? REVIEW_COLUMNS : []), ...(measured('ending') ? [ENDING_COLUMN] : [])]
  const seeded = rows.some(({ seed }) => seed !== undefined)
  const lines = rows.map(({ level, seed, runs }) => {
    const sameLevel = rows.filter((row) => row.level === level)
    const figure = ([, cell, badness]) => runs.map((r, i) => {
      if (!r) return '-'
      const text = cell(r)
      return worstCells(sameLevel.map((row) => row.runs[i]), cell, badness).has(text) ? `${text}*` : text
    }).join(' / ')
    return [level, ...(seeded ? [`${seed}`] : []), ...columns.map(figure)]
  })
  const cells = [['level', ...(seeded ? ['seed'] : []), ...columns.map(([name]) => name)], ...lines]
  const widths = cells[0].map((_, i) => Math.max(...cells.map((row) => row[i].length)))
  return cells.map((row) => row.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()).join('\n')
}
