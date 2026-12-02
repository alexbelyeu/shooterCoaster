/**
 * Level 10's ghost lantern (#1338, `GhostLantern.tsx`): how it drifts, flickers, flares and lunges at the car. Pure, in
 * world units and game seconds, so a pause holds it.
 */

/** The drift: a slow sway like a lantern on a swinging hook (rolling with it), a lazier one along it, a bob. */
export const GHOST_DRIFT = { x: 36, z: 18, y: 12, rateX: 0.55, rateZ: 0.31, rateY: 1.3, roll: 0.22 } as const

/**
 * One lunge every `period` s: for `tell` s its flame flares (the tell), then it lunges at the car over `out` s and drifts
 * back to its spot over `back` s. It closes `share` of the way to the rider, at most `max` units, never nearer than `keep`.
 */
export const LUNGE = { period: 4.6, tell: 0.8, out: 0.45, back: 1.6, share: 0.4, max: 160, keep: 180 } as const

/** The flame's scale at its flare's peak, and guttering on the hit. */
export const FLARE = { peak: 1.7, gutter: 0.3 } as const

/** Seconds into its lunge cycle (0 at the tell's start) at game second `t`. */
function cycleAt(t: number, phase: number): number {
  return (((t + phase) % LUNGE.period) + LUNGE.period) % LUNGE.period
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/** 0 at rest, 1 at the flare's peak: it swells through the tell, holds through the lunge and dies down on the way back. */
export function flareAt(t: number, phase: number): number {
  const c = cycleAt(t, phase)
  if (c < LUNGE.tell) return smooth(c / LUNGE.tell)
  const after = c - LUNGE.tell - LUNGE.out
  if (after < 0) return 1
  return after < LUNGE.back ? 1 - smooth(after / LUNGE.back) : 0
}

/** How far through its lunge it is (0 at its spot, 1 at the lunge's end): a quick dart out, a slow drift back. */
export function lungeAt(t: number, phase: number): number {
  const c = cycleAt(t, phase) - LUNGE.tell
  if (c <= 0) return 0
  if (c < LUNGE.out) {
    const u = c / LUNGE.out
    return 1 - (1 - u) * (1 - u)
  }
  const back = c - LUNGE.out
  return back < LUNGE.back ? 1 - smooth(back / LUNGE.back) : 0
}

/** The lunge's length for a ghost `distance` units from the rider. */
export function lungeReach(distance: number): number {
  return Math.min(LUNGE.max, Math.max(0, distance - LUNGE.keep) * LUNGE.share)
}

/** The flame's flicker (a scale about 1): two uneven waves, so no two ghosts flicker together. */
export function flicker(t: number, phase: number): number {
  return 1 + 0.08 * Math.sin(t * 17 + phase * 3) + 0.06 * Math.sin(t * 29.3 + phase * 7)
}

/** The flame's scale at game second `t`: flickering, swelling to `FLARE.peak` with the flare. */
export function flameScale(t: number, phase: number): number {
  return flicker(t, phase) * (1 + (FLARE.peak - 1) * flareAt(t, phase))
}
