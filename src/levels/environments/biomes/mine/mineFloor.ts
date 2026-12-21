import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { segmentDistance } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { CAVE_BOUNDS } from './caveShell'
import { FLOOR_Y, HALL, hallFloor, lakeDepthShare, rubble } from './config'
import type { Beam } from './mineLayout'

// What lies on level 10's floor (#1840), pure: rubble, old rails on their sleepers and fallen timber on the floor's
// swells, clear of the track, the lake and whatever already stands there. All of it is beams.

type V3 = [number, number, number]

/** A site in each `every`-unit square of the floor, `near` off the rails and `clear` of any standing prop; `r` each kind's reach. */
const SITE = { every: 70, near: 60, clear: 30, r: [22, 45, 34] } as const

/** Adds a beam from `a` to `b` to `beams` (`iron` or `ore` in place of timber). */
export function beam(beams: Beam[], a: V3, b: V3, thick: number, iron?: boolean, ore?: boolean): void {
  beams.push({ a, b, thick, iron, ore })
}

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
    beam(beams, [lx, y - size * 0.3, lz], [lx + Math.cos(tilt) * size, y + size * 0.4, lz + Math.sin(tilt) * size], size, false, true)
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
    low.every(({ a, b, thick }) => segmentDistance(x, z, a[0], a[2], b[0], b[2]) > SITE.clear + r + thick / 2) &&
    feet.every(([fx, , fz]) => Math.hypot(x - fx, z - fz) > SITE.clear + 20 + r) &&
    taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > tr + r + 15)
  /** A timber (or rail) lying from (ax, az) to (bx, bz), `lift` over the floor at its first end and `lift2` at its second. */
  const lay = (ax: number, az: number, bx: number, bz: number, lift: number, lift2: number, thick: number, iron?: boolean) =>
    beam(beams, [ax, hallFloor(ax, az) + lift, az], [bx, hallFloor(bx, bz) + lift2, bz], thick, iron)

  // Only on the rubble's swells (`rubble` 3+), which already keep off the drift's lane, the machines and the spire
  for (let gx = -HALL.halfWidth; gx < HALL.halfWidth; gx += SITE.every) {
    for (let gz = -HALL.halfDepth; gz < HALL.halfDepth; gz += SITE.every) {
      const x = gx + rng() * SITE.every
      const z = gz + rng() * SITE.every
      const kind = Math.floor(rng() * 3)
      const r = SITE.r[kind]
      if (rubble(x, z) < 3 || !free(x, z, r)) continue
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
        beam(beams, [x, hallFloor(x, z) - 2, z], [x + uz * lean, hallFloor(x, z) + tall, z - ux * lean], 5)
        lay(x + uz * 10, z - ux * 10, x + uz * 10 + ux * 30, z - ux * 10 + uz * 30, 2.5, 7, 5)
      }
    }
  }
}
