/** The ride figures an upright phone is judged on (#2288), the same for the nightly's phone report and the review's desktop / phone table. */

export const PHONE_SIZE = '390x844'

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

const stillCell = (still) => (still ? `${still.seconds.toFixed(1)} s` : 'none')

const COLUMNS = [
  ['nothing shootable', (r) => `${(r.noTargetShare * 100).toFixed(0)}%`],
  ['longest gap', (r) => `${r.longestGapSeconds.toFixed(1)} s`],
  ['killed', (r) => `${(r.challenge.killShare * 100).toFixed(0)}%`],
  ['central boss windows', (r) => (r.bossAim ? `${r.bossAim.mostlyCentral} of ${r.bossAim.windows.length}` : 'no fight')],
  ['chain losses', (r) => `${r.chainLosses.length}`],
]

/** The review's own (#2418, #2518), left out of a table no run of which measured them (the nightly's phone report). */
const REVIEW_COLUMNS = [
  ['≤1 target before the boss', (r) => (r.thin.shareBeforeBoss === null ? 'no ride' : `${(r.thin.shareBeforeBoss * 100).toFixed(0)}%`)],
  ['same picture', (r) => stillCell(r.still.ride)],
  ['in the fight', (r) => stillCell(r.still.fight)],
  ['fight with ≤1 target', (r) => (r.still.fightThinShare === null ? 'no fight' : `${(r.still.fightThinShare * 100).toFixed(0)}%`)],
]

function endingCell({ emptySeconds, boss, bossFramed, chainsLost }) {
  const stands = { none: 'no boss', active: bossFramed ? 'boss in' : 'boss OUT' }[boss] ?? 'boss beaten'
  return `${emptySeconds.toFixed(1)} s, ${stands}, ${chainsLost} lost`
}

/** A weak player's own (#3055): the last 8 s with nothing to shoot, the boss as the ride stops, chains lost in its fight. */
const ENDING_COLUMN = ['ending: empty, boss, chains', (r) => (r.ending ? endingCell(r.ending) : 'not measured')]

/**
 * A row a level; a cell holds each of its `runs`' figure, ` / ` between, `-` for a run not made.
 * A run: `pacingMetrics`' figures with its `challenge`, `bossAim` (null when the boss never fought), `chainLosses` and, from a review, `still` (`stillMetrics`), `thin` (`thinMetrics`) and, below the default rate, `ending` (`rideEnding`).
 * @param {{ level: string, runs: ({ noTargetShare: number, longestGapSeconds: number, challenge: { killShare: number }, bossAim: { mostlyCentral: number, windows: object[] } | null, chainLosses: object[], still?: { ride: { seconds: number } | null, fight: { seconds: number } | null, fightThinShare: number | null }, thin?: { shareBeforeBoss: number | null }, ending?: { emptySeconds: number, boss: string, bossFramed: boolean, chainsLost: number } | null } | null)[] }[]} rows
 */
export function figuresTable(rows) {
  const measured = (figure) => rows.some(({ runs }) => runs.some((r) => r?.[figure]))
  const columns = [...COLUMNS, ...(measured('still') ? REVIEW_COLUMNS : []), ...(measured('ending') ? [ENDING_COLUMN] : [])]
  const cells = [
    ['level', ...columns.map(([name]) => name)],
    ...rows.map(({ level, runs }) => [level, ...columns.map(([, figure]) => runs.map((r) => (r ? figure(r) : '-')).join(' / '))]),
  ]
  const widths = cells[0].map((_, i) => Math.max(...cells.map((row) => row[i].length)))
  return cells.map((row) => row.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()).join('\n')
}
