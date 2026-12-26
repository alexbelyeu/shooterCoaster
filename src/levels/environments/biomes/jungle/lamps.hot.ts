/**
 * The temple passage's lamps (#2690): a spider on its walls puts out the pair in its stretch until it is shot or moves on.
 * Spiders mark their pair each frame (`snuff`); the passage eases the lamps and clears the marks (`relight`).
 */
export const LAMPS = { pairs: 6, spacing: 110, outS: 0.2, backS: 0.5 } as const

const lit = new Float32Array(LAMPS.pairs).fill(1)
/** 1 where a spider is over the pair this frame. */
const out = new Uint8Array(LAMPS.pairs)

/** A spider `x` along the passage, from its middle toward the east door. */
export function snuff(x: number): void {
  out[Math.floor(x / LAMPS.spacing + LAMPS.pairs / 2)] = 1
}

/** `moved` game seconds on; true if any lamp changed. A paused clock keeps the marks. */
export function relight(moved: number): boolean {
  let changed = false
  if (moved > 0) {
    for (let k = 0; k < LAMPS.pairs; k++) {
      const was = lit[k]
      lit[k] = Math.min(1, Math.max(0, was + (out[k] ? -moved / LAMPS.outS : moved / LAMPS.backS)))
      changed ||= lit[k] !== was
      out[k] = 0
    }
  }
  return changed
}

/** How lit the passage is at `x`, 0 to 1, blended from pair to pair. */
export function lampLight(x: number): number {
  const last = LAMPS.pairs - 1
  const at = Math.min(last, Math.max(0, x / LAMPS.spacing + last / 2))
  const k = Math.floor(at)
  return lit[k] + (lit[Math.min(last, k + 1)] - lit[k]) * (at - k)
}
