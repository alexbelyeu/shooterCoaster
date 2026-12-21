// The storm in level 9's cloud deck (#2100), pure: its lightning. One strike in each `SLOT` s of game time, at a seeded moment
// within its first `JITTER` of it, so strikes come 1.9 to 2.9 s apart, each a seeded strength (from `FAINTEST`) and bearing. A
// strike cracks on at once, holds `STRIKE_HOLD` s and fades over `DECAY` s, and the last has faded before the next: so the storm's
// light never pops on and off between two of the ride review's flicker probes (`scripts/flicker.mjs`, 0.5 s apart), which would
// count as a flicker spike.

const SLOT = 2.4
const JITTER = 0.2
export const STRIKE_HOLD = 0.15
const DECAY = 0.7
const FAINTEST = 0.35

/** A strike's light and bearing (radians round the camera, as `atan2(z, x)`). */
export interface Strike {
  level: number
  bearing: number
}

const seeded = (n: number, k: number) => {
  const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** When strike `n` cracks, in game seconds. */
export function strikeAt(n: number): number {
  return (n + seeded(n, 1) * JITTER) * SLOT
}

/** A strike's light, 0..1, `age` seconds after it cracks. */
export function strikeLight(age: number): number {
  if (age < 0) return 0
  return age < STRIKE_HOLD ? 1 : Math.exp(-(age - STRIKE_HOLD) / DECAY)
}

/** The storm's lightning at game time `time`, written into `out`: the brightest of the strikes still lit. */
export function lightningAt(time: number, out: Strike): Strike {
  out.level = 0
  const now = Math.floor(time / SLOT)
  for (let n = now - 3; n <= now; n++) {
    const level = (FAINTEST + (1 - FAINTEST) * seeded(n, 2)) * strikeLight(time - strikeAt(n))
    if (level > out.level) {
      out.level = level
      out.bearing = seeded(n, 3) * 2 * Math.PI
    }
  }
  return out
}
