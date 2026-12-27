import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { segmentDistance } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { CAVE_BOUNDS } from './caveShell'
import { FLOOR_Y, HALL, hallFloor, lakeDepthShare, rubble, stopeShare } from './config'
import type { Beam } from './mineLayout'

// What lies on level 10's floor (#1840), pure: heaps of ore on the floor's swells, clear of the track, the lake and
// whatever already stands there. All of it is beams.

type V3 = [number, number, number]

/** A site in each `every`-unit square of the floor, `near` off the rails and `clear` of any standing prop. */
const SITE = { every: 70, near: 72, clear: 52, apart: 59 } as const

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
  const taken: [number, number][] = []
  const free = (x: number, z: number) =>
    !index.near(x, z, SITE.near) &&
    lakeDepthShare(x, z) < -0.06 &&
    stopeShare(x, z) < -0.1 &&
    CAVE_BOUNDS.shell!.inside(x, FLOOR_Y + 40, z) &&
    low.every(({ a, b, thick }) => segmentDistance(x, z, a[0], a[2], b[0], b[2]) > SITE.clear + thick / 2) &&
    feet.every(([fx, , fz]) => Math.hypot(x - fx, z - fz) > SITE.clear + 20) &&
    taken.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > SITE.apart)
  // Only on the rubble's swells (`rubble` 3+), which already keep off the drift's lane, the machines and the spire
  for (let gx = -HALL.halfWidth; gx < HALL.halfWidth; gx += SITE.every) {
    for (let gz = -HALL.halfDepth; gz < HALL.halfDepth; gz += SITE.every) {
      const x = gx + rng() * SITE.every
      const z = gz + rng() * SITE.every
      if (rubble(x, z) < 3 || !free(x, z)) continue
      taken.push([x, z])
      oreLumps(rng, x, z, 0, 22, 3 + Math.floor(rng() * 3), beams)
    }
  }
}
