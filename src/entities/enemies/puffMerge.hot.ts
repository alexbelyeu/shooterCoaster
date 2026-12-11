/**
 * The per-frame calls of `puffMerge.ts` (#1401): they allocate nothing (`sc/no-hot-path-alloc` holds them to it).
 */
import { BOLT, PULL, STORM, dist, formThrees, swellAt, threeOf } from './puffMerge'
import type { Flock, P3 } from './puffMerge'

/**
 * Advances the flock to game second `t` (once per frame however many members ask) under a gust of `gust` (`gustAt`,
 * signed; only its strength counts): chooses the threes once the wave is in, then drifts each whole one together.
 */
export function stepFlock(flock: Flock, t: number, gust: number): void {
  if (flock.firstAt < 0 || t <= flock.lastT) return
  if (!flock.formed) {
    if (t - flock.firstAt >= PULL.formS) formThrees(flock)
    flock.lastT = t
    return
  }
  const dt = t - flock.lastT
  flock.lastT = t
  const rate = (1 + PULL.gust * Math.abs(gust)) / PULL.seconds
  for (const three of flock.threes) {
    if (three.broken || three.mergedAt >= 0) continue
    three.pull = Math.min(1, three.pull + dt * rate)
    if (three.pull >= 1) three.mergedAt = t
  }
}

/**
 * Where the member's drift is anchored at game second `t` (into `out`): its slot, pulled towards its three's centre until
 * it sits `touch` from it, then (an eaten one) into the centre as the three swell into one.
 */
export function pulledTo(flock: Flock, index: number, t: number, out: P3): P3 {
  const s = flock.spawns[index]
  const three = threeOf(flock, index)
  out.x = s.x
  out.y = s.y
  out.z = s.z
  if (!three) return out
  const c = three.centre
  const d = dist(s, c)
  if (d < 1e-6) return out
  const ease = three.pull * three.pull * (3 - 2 * three.pull)
  const into = ease * Math.max(0, 1 - PULL.touch / d) + swellAt(three, t) * Math.min(1, PULL.touch / d)
  out.x = s.x + (c.x - s.x) * into
  out.y = s.y + (c.y - s.y) * into
  out.z = s.z + (c.z - s.z) * into
  return out
}

/** How far a thunderhead has risen `since` s after it swelled: 0 while it rumbles, then easing up; -1 once it is gone. */
export function stormRise(since: number): number {
  const u = (since - STORM.lifeS) / STORM.goS
  if (u >= 1) return -1
  return u <= 0 ? 0 : STORM.rise * u * u
}

/** How many bolts a thunderhead has thrown `since` s after it swelled (none once it starts rising). */
export function boltsBy(since: number): number {
  const s = Math.min(since, STORM.lifeS)
  return s < BOLT.first ? 0 : Math.floor((s - BOLT.first) / BOLT.period) + 1
}

/**
 * Where a bolt from `from` ends (into `out`): past the camera at `cam`, `BOLT.side` to its `side` of the camera's `right`
 * and `BOLT.drop` down its `up` (both unit), squared off the bolt's line so that is its closest approach, then carried
 * `BOLT.overshoot` on. It passes the car and never hits it.
 */
export function boltPass(from: P3, cam: P3, right: P3, up: P3, side: 1 | -1, out: P3): P3 {
  let dx = cam.x - from.x
  let dy = cam.y - from.y
  let dz = cam.z - from.z
  const len = Math.hypot(dx, dy, dz) || 1
  dx /= len
  dy /= len
  dz /= len
  let ox = right.x * BOLT.side * side - up.x * BOLT.drop
  let oy = right.y * BOLT.side * side - up.y * BOLT.drop
  let oz = right.z * BOLT.side * side - up.z * BOLT.drop
  const along = ox * dx + oy * dy + oz * dz
  ox -= dx * along
  oy -= dy * along
  oz -= dz * along
  const k = Math.hypot(BOLT.side, BOLT.drop) / (Math.hypot(ox, oy, oz) || 1)
  // The pass point, then on along the line through it from the cloud.
  const px = cam.x + ox * k
  const py = cam.y + oy * k
  const pz = cam.z + oz * k
  const on = BOLT.overshoot / (Math.hypot(px - from.x, py - from.y, pz - from.z) || 1)
  out.x = px + (px - from.x) * on
  out.y = py + (py - from.y) * on
  out.z = pz + (pz - from.z) * on
  return out
}
