/** When the ride has little to shoot, not only how much of it (#2518): the ride review's spells and the table's share before the boss. */

/** The shortest spells the review lists, in level seconds. */
export const EMPTY_SPELL_S = 0.4
export const THIN_SPELL_S = 1.5
const BEATEN = new Set(['defeated', 'done'])
/** Nobody has aimed yet this soon after GO (the pacing gate's grace). */
const GRACE_S = 2

const round = (x) => Number(x.toFixed(2))

/**
 * The spells of at least `seconds` with at most `most` things to shoot, from GO until the boss is beaten. His tell counts.
 * @param {{ t: number | null, targets: number, bossStage?: string | null }[]} samples in level-time order, each holding until the next
 * @param {number} end the run's length in level seconds
 * @returns {{ start: number, end: number }[]}
 */
export function spells(samples, end, most, seconds) {
  const found = []
  let start = null
  const close = (t) => {
    if (start !== null && t - start >= seconds - 1e-6) found.push({ start: round(start), end: round(t) })
    start = null
  }
  for (const s of samples) {
    if (s.t === null) continue
    if (BEATEN.has(s.bossStage)) {
      close(s.t)
      return found
    }
    if (s.targets <= most) start ??= s.t
    else close(s.t)
  }
  close(end)
  return found
}

/** The share of the ride, from 2 s in until the boss's tell, with one thing to shoot or none; null with no ride there. */
export function thinShareBeforeBoss(samples) {
  const tell = samples.findIndex((s) => s.bossTell || s.bossStage === 'active')
  const ride = samples.slice(0, tell < 0 ? undefined : tell).filter((s) => s.t !== null && s.t >= GRACE_S)
  return ride.length ? round(ride.filter((s) => s.targets <= 1).length / ride.length) : null
}

export function thinMetrics(samples, end) {
  return {
    empty: spells(samples, end, 0, EMPTY_SPELL_S),
    thin: spells(samples, end, 1, THIN_SPELL_S),
    shareBeforeBoss: thinShareBeforeBoss(samples),
  }
}

const list = (found) => found.map((s) => `${s.start.toFixed(1)}-${s.end.toFixed(1)}`).join(', ')
const line = (name, found) => `${name}: ${found.length ? `${list(found)} s` : 'none'}`

export function thinLines({ empty, thin, shareBeforeBoss }) {
  return [
    line(`nothing shootable for ${EMPTY_SPELL_S} s or more`, empty),
    line(`one target or none for ${THIN_SPELL_S} s or more`, thin),
    `one target or none before the boss: ${shareBeforeBoss === null ? 'no ride' : `${(shareBeforeBoss * 100).toFixed(0)}% of the ride`}`,
  ]
}
