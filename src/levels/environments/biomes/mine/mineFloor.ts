import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { segmentDistance } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { CAVE_BOUNDS } from './caveShell'
import { FLOOR_Y, RUBBLE, hallFloor, lakeDepthShare } from './config'
import type { Beam } from './mineLayout'

// What lies on level 10's floor beside the ride (#1840), pure, from the arc table: rubble, old rails on their sleepers
// and fallen timber, clear of the track, the lake and whatever already stands there. All of it is beams.

type V3 = [number, number, number]

/** A site each side of the ride every `every` units, `near` to `far` out from the rails, `clear` from any standing prop; `r` each kind's reach. */
const SITE = { every: 70, near: 60, far: 300, clear: 30, r: [22, 45, 34] } as const

/** `n` lumps of ore spilled on the floor round (x, z), `r0` to `r0 + dr` out (the carts' spilled ore shares it). */
export function oreLumps(rng: () => number, x: number, z: number, r0: number, dr: number, n: number, beams: Beam[]): void {
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2
    const d = r0 + rng() * dr
    const size = 2.5 + rng() * 3.5
    const lx = x + Math.cos(a) * d
    const lz = z + Math.sin(a) * d
    const tilt = rng() * Math.PI
    const y = hallFloor(lx, lz)
    beams.push({ a: [lx, y - size * 0.3, lz], b: [lx + Math.cos(tilt) * size, y + size * 0.4, lz + Math.sin(tilt) * size], thick: size, ore: true })
  }
}

/**
 * The floor's dressing, pushed onto `beams`, which holds every beam already placed (what stands on the floor keeps
 * `SITE.clear` round it); `feet` are the floor crystals' feet.
 */
export function floorDressing(t: ArcTable, beams: Beam[], feet: readonly V3[]): void {
  const index = buildTrackIndex(t)
  const rng = createRng(1840)
  const low = beams.filter((b) => Math.min(b.a[1], b.b[1]) < FLOOR_Y + 60)
  const taken: V3[] = []
  const free = (x: number, z: number, r: number) =>
    !index.near(x, z, SITE.near - 10 + r) &&
    lakeDepthShare(x, z) < -0.06 &&
    CAVE_BOUNDS.shell!.inside(x, FLOOR_Y + 40, z) &&
    RUBBLE.flat.every(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) > fr + r) &&
    low.every(({ a, b, thick }) => segmentDistance(x, z, a[0], a[2], b[0], b[2]) > SITE.clear + r + thick / 2) &&
    feet.every(([fx, , fz]) => Math.hypot(x - fx, z - fz) > SITE.clear + 20 + r) &&
    taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > tr + r + 15)
  /** A timber (or rail) lying from (ax, az) to (bx, bz), `lift` over the floor at its first end and `lift2` at its second. */
  const lay = (ax: number, az: number, bx: number, bz: number, lift: number, lift2: number, thick: number, iron?: boolean) =>
    beams.push({ a: [ax, hallFloor(ax, az) + lift, az], b: [bx, hallFloor(bx, bz) + lift2, bz], thick, iron })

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
      const kind = Math.floor(rng() * 3)
      const r = SITE.r[kind]
      if (!free(x, z, r)) continue
      taken.push([x, z, r])
      const ux = Math.cos(rng() * Math.PI * 2)
      const uz = Math.sqrt(1 - ux * ux) * (rng() < 0.5 ? 1 : -1)
      if (kind === 0) oreLumps(rng, x, z, 0, r, 3 + Math.floor(rng() * 3), beams)
      else if (kind === 1) {
        // A length of old track: two rails (one end of one sprung up) on sleepers, some gone
        const half = 25 + rng() * 18
        const sprung = rng() < 0.4 ? 5 : 1
        for (const g of [7, -7]) lay(x - ux * half - uz * g, z - uz * half + ux * g, x + ux * half - uz * g, z + uz * half + ux * g, 1, g > 0 ? sprung : 1, 1.6, true)
        for (let k = 4 - half; k < half; k += 14) if (rng() > 0.25) lay(x + ux * k + uz * 11, z + uz * k - ux * 11, x + ux * k - uz * 11, z + uz * k + ux * 11, -0.5, -0.5, 2.4)
      } else {
        // A timber prop left standing, leaning, and a beam fallen from it with one end up on the floor's rubble
        const tall = 30 + rng() * 18
        const lean = (rng() - 0.5) * 14
        beams.push({ a: [x, hallFloor(x, z) - 2, z], b: [x + uz * lean, hallFloor(x, z) + tall, z - ux * lean], thick: 5 })
        lay(x + uz * 10, z - ux * 10, x + uz * 10 + ux * 30, z - ux * 10 + uz * 30, 2.5, 7, 5)
      }
    }
  }
}
