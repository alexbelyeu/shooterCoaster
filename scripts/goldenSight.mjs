/** How long a ride review's rider can shoot the world's hidden golden target (#1304), and the least an upright phone may have (#3147). */

/** An upright phone's least seconds with the target shootable: in all, and in one stretch. */
export const PHONE_GOLDEN_S = { total: 2.5, stretch: 1.2 }

const round = (x) => Number(x.toFixed(2))

/**
 * Seconds the golden target was shootable, in all and in its longest stretch, between which level seconds; `left` once it has gone
 * (the boss's tell), so a review stopped early isn't judged. Null when it was never out.
 * @param {{ t: number, golden?: string | null }[]} samples a review's timeline, one row a step
 * @param {number} stepS seconds a row
 */
export function goldenSight(samples, stepS) {
  if (!samples.some((s) => s.golden)) return null
  let steps = 0
  let stretch = 0
  let longest = 0
  let from = null
  let to = null
  for (const { t, golden } of samples) {
    if (golden !== 'shootable') {
      stretch = 0
      continue
    }
    steps++
    longest = Math.max(longest, ++stretch)
    from ??= t
    to = t
  }
  return { total: round(steps * stepS), stretch: round(longest * stepS), from, to, left: !samples.at(-1).golden }
}

/** Why a phone can't fairly win the Hidden Gold, or null: only of a target whose whole time out was ridden. */
export function phoneGoldenProblem(sight) {
  if (!sight?.left) return null
  const { total, stretch } = PHONE_GOLDEN_S
  if (sight.total >= total && sight.stretch >= stretch) return null
  return `HIDDEN GOLD OUT OF A PHONE'S REACH: shootable ${sight.total.toFixed(1)} s, ${sight.stretch.toFixed(1)} s in one stretch, want ${total} s and ${stretch} s`
}
