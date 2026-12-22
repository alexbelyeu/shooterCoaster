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

const COLUMNS = [
  ['nothing shootable', (r) => `${(r.noTargetShare * 100).toFixed(0)}%`],
  ['longest gap', (r) => `${r.longestGapSeconds.toFixed(1)} s`],
  ['killed', (r) => `${(r.challenge.killShare * 100).toFixed(0)}%`],
  ['central boss windows', (r) => (r.bossAim ? `${r.bossAim.mostlyCentral} of ${r.bossAim.windows.length}` : 'no fight')],
  ['chain losses', (r) => `${r.chainLosses.length}`],
]

/**
 * A row a level; a cell holds each of its `runs`' figure, ` / ` between, `-` for a run not made.
 * A run: `pacingMetrics`' figures with its `challenge`, `bossAim` (null when the boss never fought) and `chainLosses`.
 * @param {{ level: string, runs: ({ noTargetShare: number, longestGapSeconds: number, challenge: { killShare: number }, bossAim: { mostlyCentral: number, windows: object[] } | null, chainLosses: object[] } | null)[] }[]} rows
 */
export function figuresTable(rows) {
  const cells = [
    ['level', ...COLUMNS.map(([name]) => name)],
    ...rows.map(({ level, runs }) => [level, ...COLUMNS.map(([, figure]) => runs.map((r) => (r ? figure(r) : '-')).join(' / '))]),
  ]
  const widths = cells[0].map((_, i) => Math.max(...cells.map((row) => row[i].length)))
  return cells.map((row) => row.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()).join('\n')
}
