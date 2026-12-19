import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { createRng } from '@/utils/rng'
import { CAVE_BOUNDS } from './caveShell'
import { FLOOR_Y, RUBBLE, hallFloor, lakeDepthShare, rubble as heave } from './config'
import type { Beam } from './mineLayout'

// What lies on level 10's floor beside the ride (#1840), pure, from the arc table: rubble, old rails on their sleepers,
// timber props, fallen beams, spoil heaps and puddles, clear of the track, the lake and whatever already stands there.

type V3 = [number, number, number]

/** A spoil heap `h` tall from its foot at `y`, or a puddle (`h` 0) with its water at `y`; `r` across. */
export interface Mound {
  x: number
  y: number
  z: number
  r: number
  h: number
}

export interface FloorDressing {
  beams: Beam[]
  heaps: Mound[]
  puddles: Mound[]
}

/** A site each side of the ride every `every` units, `near` to `far` out from the rails, `clear` from any standing prop. */
const SITE = { every: 70, near: 60, far: 300, clear: 30 } as const
/** A puddle lies on level rock: no rubble within one floor-mesh cell (6000 / 128) of its rim, its water `lift` over the rock. */
const PUDDLE = { margin: 50, lift: 0.6 } as const

/** Plan distance from (x, z) to the segment ab. */
function planToSegment(x: number, z: number, a: V3, b: V3): number {
  const ex = b[0] - a[0]
  const ez = b[2] - a[2]
  const k = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / (ex * ex + ez * ez || 1)))
  return Math.hypot(x - a[0] - ex * k, z - a[2] - ez * k)
}

/** Whether the floor round (x, z) out past `r` is level rock, so a puddle there lies flat on it. */
function level(x: number, z: number, r: number): boolean {
  for (let a = 0; a < 6.3; a += 0.8) if (heave(x + Math.cos(a) * (r + PUDDLE.margin), z + Math.sin(a) * (r + PUDDLE.margin)) > 0) return false
  return heave(x, z) === 0
}

/**
 * The floor's dressing: `standing` is every beam already placed (what stands on the floor keeps `SITE.clear` round it),
 * `feet` the floor crystals' feet.
 */
export function floorDressing(t: ArcTable, standing: readonly Beam[], feet: readonly V3[]): FloorDressing {
  const index = buildTrackIndex(t)
  const rng = createRng(1840)
  const low = standing.filter((b) => Math.min(b.a[1], b.b[1]) < FLOOR_Y + 60)
  const taken: V3[] = []
  const out: FloorDressing = { beams: [], heaps: [], puddles: [] }
  const free = (x: number, z: number, r: number) =>
    !index.near(x, z, SITE.near - 10 + r) &&
    lakeDepthShare(x, z) < -0.06 &&
    CAVE_BOUNDS.shell!.inside(x, FLOOR_Y + 40, z) &&
    RUBBLE.flat.every(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) > fr + r) &&
    low.every((b) => planToSegment(x, z, b.a, b.b) > SITE.clear + r + b.thick / 2) &&
    feet.every(([fx, , fz]) => Math.hypot(x - fx, z - fz) > SITE.clear + 20 + r) &&
    taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > tr + r + 15)
  /** A timber (or rail) lying from (ax, az) to (bx, bz), `lift` over the floor at each end. */
  const lay = (ax: number, az: number, bx: number, bz: number, lift: number, lift2: number, thick: number, kind?: Partial<Beam>) =>
    out.beams.push({ a: [ax, hallFloor(ax, az) + lift, az], b: [bx, hallFloor(bx, bz) + lift2, bz], thick, ...kind })
  const rubble = (x: number, z: number, r: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = rng() * Math.PI * 2
      const d = r * Math.sqrt(rng())
      const size = 2.5 + rng() * 4
      const lx = x + Math.cos(a) * d
      const lz = z + Math.sin(a) * d
      const tilt = rng() * Math.PI
      lay(lx, lz, lx + Math.cos(tilt) * size, lz + Math.sin(tilt) * size, -size * 0.3, size * 0.4, size, { ore: true })
    }
  }

  let next = 0
  for (let i = 1; i < t.count; i++) {
    if (t.s[i] < next) continue
    next = t.s[i] + SITE.every
    const fl = Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]) || 1
    const fx = (t.x[i] - t.x[i - 1]) / fl
    const fz = (t.z[i] - t.z[i - 1]) / fl
    for (const side of [1, -1]) {
      const d = SITE.near + rng() * (SITE.far - SITE.near)
      const x = t.x[i] - fz * d * side + fx * (rng() - 0.5) * SITE.every
      const z = t.z[i] + fx * d * side + fz * (rng() - 0.5) * SITE.every
      const kind = Math.floor(rng() * 6)
      const r = [22, 45, 30, 38, 26 + rng() * 20, 12 + rng() * 14][kind]
      if (!free(x, z, r)) continue
      if (kind === 5 && !level(x, z, r)) continue
      taken.push([x, z, r])
      // Along and across the site's own heading
      const yaw = rng() * Math.PI * 2
      const ux = Math.cos(yaw)
      const uz = Math.sin(yaw)
      if (kind === 0) rubble(x, z, r, 3 + Math.floor(rng() * 3))
      else if (kind === 1) {
        // A length of old track: two rails (one end of one sprung up) on sleepers, some gone or knocked askew
        const half = 25 + rng() * 18
        const sprung = rng() < 0.4 ? 5 : 1
        for (const g of [7, -7]) lay(x - ux * half - uz * g, z - uz * half + ux * g, x + ux * half - uz * g, z + uz * half + ux * g, 1, g > 0 ? sprung : 1, 1.6, { iron: true })
        for (let k = -half + 4; k < half; k += 14) {
          if (rng() < 0.25) continue
          const skew = (rng() - 0.5) * 0.5
          const sx = -Math.sin(yaw + skew) * 11
          const sz = Math.cos(yaw + skew) * 11
          lay(x + ux * k - sx, z + uz * k - sz, x + ux * k + sx, z + uz * k + sz, -0.5, -0.5, 2.4)
        }
      } else if (kind === 2) {
        // A timber prop left standing, leaning, its cap still on it or fallen beside it
        const tall = 30 + rng() * 18
        const lean = (rng() - 0.5) * 14
        const top: V3 = [x + uz * lean, hallFloor(x, z) + tall, z - ux * lean]
        out.beams.push({ a: [x, hallFloor(x, z) - 2, z], b: top, thick: 5 })
        if (rng() < 0.5) out.beams.push({ a: [top[0] - ux * 15, top[1], top[2] - uz * 15], b: [top[0] + ux * 15, top[1], top[2] + uz * 15], thick: 5 })
        else lay(x + uz * 10, z - ux * 10, x + uz * 10 + ux * 30, z - ux * 10 + uz * 30, 2.5, 2.5, 5)
      } else if (kind === 3) {
        // Fallen beams: one along the floor, another across it with one end up on it
        const long = 22 + rng() * 14
        lay(x - ux * long, z - uz * long, x + ux * long, z + uz * long, 2.5, 2.5, 5)
        lay(x - uz * long, z + ux * long, x + uz * 4, z - ux * 4, 2.5, 7, 5)
      } else if (kind === 4) {
        out.heaps.push({ x, y: hallFloor(x, z) - 2, z, r, h: r * (0.35 + rng() * 0.2) })
        rubble(x, z, r * 1.2, 2)
      } else out.puddles.push({ x, y: FLOOR_Y + PUDDLE.lift, z, r, h: 0 })
    }
  }
  return out
}
