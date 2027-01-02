/** How much of the picture one creature covers, and for how long (#3403): the ride review's lines and the table's cell. The shares are drawn ones (`src/testing/creatureCover.ts`). */

export const COVER_MAX = 0.2
/** The boss and the champion are read every this many steps: they are large for seconds on end, and each reading draws the world. */
export const GIANTS_EVERY = 5

const round = (x) => Number(x.toFixed(2))

/**
 * The largest creature of the run and every stretch in which one covers over a fifth of the picture, in the order they start.
 * @param {{ t: number, covers: { id: string, type: string, share: number }[] }[]} readings in level-time order, each holding until the next
 * @param {number} end the run's length in level seconds
 */
function coverOf(readings, end) {
  let largest = null
  const over = []
  let open = new Map()
  const close = (stretch, t) => { stretch.end = round(t) }
  for (const { t, covers } of readings) {
    const still = new Map()
    for (const { id, type, share } of covers) {
      if (!largest || share > largest.share) largest = { type, share, t: round(t) }
      if (share <= COVER_MAX) continue
      const stretch = open.get(id) ?? { type, start: round(t), end: null, share }
      if (!open.has(id)) over.push(stretch)
      stretch.share = Math.max(stretch.share, share)
      still.set(id, stretch)
    }
    for (const [id, stretch] of open) if (!still.has(id)) close(stretch, t)
    open = still
  }
  for (const stretch of open.values()) close(stretch, end)
  return { largest, over }
}

/** @param {{ t: number | null, cover: { id: string, type: string, share: number }[], giants: { id: string, type: string, share: number }[] | null }[]} samples `giants` null on a step that didn't read them */
export function coverMetrics(samples, end) {
  const timed = samples.filter((s) => s.t !== null)
  return {
    enemies: coverOf(timed.map((s) => ({ t: s.t, covers: s.cover })), end),
    giants: coverOf(timed.filter((s) => s.giants).map((s) => ({ t: s.t, covers: s.giants })), end),
  }
}

const percent = (share) => `${(share * 100).toFixed(0)}%`

export const coverCell = ({ enemies: { largest } }) => (largest ? `${percent(largest.share)} ${largest.type}` : 'under 10%')

function line(name, { largest, over }) {
  if (!largest) return `${name}: none over 10%`
  const stretches = over.map((s) => `${s.type} ${s.start.toFixed(1)}-${s.end.toFixed(1)} s (${percent(s.share)})`).join(', ')
  return `${name}: ${largest.type} ${percent(largest.share)} at ${largest.t.toFixed(1)} s; over ${percent(COVER_MAX)}: ${stretches || 'never'}`
}

export const coverLines = ({ enemies, giants }) => [
  line('one enemy covers the picture most', enemies),
  line('boss and champion, meant to be big', giants),
]
