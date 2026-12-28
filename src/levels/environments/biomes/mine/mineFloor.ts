import type { ArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { FLOOR_Y, STATION_Z, hallFloor } from './config'
import type { Beam, MineLayout } from './mineLayout'

// What lies on level 10's floor (#1840, #2863), pure: spilled ore, spoil heaps and the old workings by the station. All of it
// is beams.

type V3 = [number, number, number]

/** The spoil heaps' middles (x, z), beside the station's straight, inside and outside the turn, then by the drift. */
export const HEAPS = [[-660, 1330], [-960, 1140], [-1060, 1312], [-1170, -800]] as const
/** A spilled lump of ore, at its smallest. */
const SPILL = 2.5
/** A cable drum's radius. */
const DRUM = 18

/** Adds a beam from `a` to `b` to `beams` (`iron` or `ore` in place of timber). */
export function beam(beams: Beam[], a: V3, b: V3, thick: number, iron?: boolean, ore?: boolean): void {
  beams.push({ a, b, thick, iron, ore })
}

/** `n` lumps of ore on the floor round (x, z), `r0` to `r0 + dr` out, the smallest `least` across: spilled off a cart, or (bigger) piled in a heap. */
export function oreLumps(rng: () => number, x: number, z: number, r0: number, dr: number, n: number, beams: Beam[], least = SPILL): void {
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2
    const out = rng()
    const d = r0 + out * dr
    const size = least * (1 + rng() * 1.4)
    const lx = x + Math.cos(a) * d
    const lz = z + Math.sin(a) * d
    const tilt = rng() * Math.PI
    const y = hallFloor(lx, lz)
    beam(beams, [lx, y - size * 0.3, lz], [lx + Math.cos(tilt) * size, y + size * 0.4 + (least - SPILL) * 2 * (1 - out), lz + Math.sin(tilt) * size], size, false, true)
  }
}

/** The place `d` along the line from arc distance `s`, `r` to the rider's right, at height `y` (the floor or the lake's bed without one). */
export function beside(t: ArcTable, s: number, d: number, r: number, y?: number): V3 {
  const i = sampleAtOrAfter(t, s)
  const dx = t.x[i + 1] - t.x[i]
  const dz = t.z[i + 1] - t.z[i]
  const l = Math.hypot(dx, dz)
  const x = t.x[i] + (dx * d - dz * r) / l
  const z = t.z[i] + (dz * d + dx * r) / l
  return [x, y ?? hallFloor(x, z), z]
}

/**
 * What lies on the slope from the drift's end round to the lake (#2906): cable drums, timber and tipped carts in turn, `count`
 * of them `every` units from arc distance `from`, `off` the rails. Every fourth is on the rider's right, the rest outside the
 * turn, which a phone's narrow view looks across.
 */
export const CASTOFFS = { from: 4130, every: 72, count: 11, off: 44 } as const

/** Lays the `CASTOFFS`, a lantern by each cart. */
export function castoffs(t: ArcTable, { beams, lanterns, carts }: Pick<MineLayout, 'beams' | 'lanterns' | 'carts'>): void {
  for (let k = 0; k < CASTOFFS.count; k++) {
    const side = k % 4 === 2 ? 1 : -1
    const at = (d: number, r: number, y: number) => beside(t, CASTOFFS.from + k * CASTOFFS.every, d, side * CASTOFFS.off + r, FLOOR_Y + y)
    if (k % 3 === 0) {
      // A cable drum stood on its rims, a spoke across each, the cable wound between them
      for (const r of [-11, 11]) {
        const rim = (n: number) => at(DRUM * Math.cos((n * Math.PI) / 4), r, DRUM + DRUM * Math.sin((n * Math.PI) / 4))
        for (let n = 0; n < 8; n++) beam(beams, rim(n), rim(n + 1), 4)
        beam(beams, rim(1), rim(5), 4)
      }
      beam(beams, at(0, -9, DRUM), at(0, 9, DRUM), DRUM, true)
    } else if (k % 3 === 1) {
      // Six spare timbers stacked three, two, one
      for (let row = 0; row < 3; row++) {
        for (let n = row - 2; n <= 2 - row; n += 2) beam(beams, at(-26, n * 3.5, 3 + row * 6), at(26, n * 3.5, 3 + row * 6), 6)
      }
    } else {
      const [x, y, z] = at(0, 0, 8)
      const [ax, , az] = at(1, 0, 0)
      carts.push({ x, y, z, yaw: Math.atan2(ax - x, az - z) + 0.5, tip: side * 1.8 })
      lanterns.push(at(24, 0, 7))
    }
  }
}

/**
 * The old workings the ride leaves the station through (#2863): on the rider's left a shored-up wall and
 * the crusher outside the turn; and the spoil heaps (`HEAPS`). The ore carts on his right stand on their spurs (`cartSpurs`).
 */
export function workings(rng: () => number, beams: Beam[]): void {
  const y = FLOOR_Y
  const wall = STATION_Z + 62
  for (let x = -260; x >= -500; x -= 60) beam(beams, [x, y, wall], [x, y + 80, wall + 20], 8)
  for (const h of [16, 40, 64]) beam(beams, [-245, y + h, wall + 10], [-515, y + h, wall + 10], 8)
  // The crusher: four legs, and a hopper's two lips
  const x = -1110
  const z = STATION_Z + 80
  for (const s of [-1, 1]) {
    for (const e of [-20, 20]) beam(beams, [x + s * 40, y, z + e], [x + s * 20, y + 80, z + e], 6)
    beam(beams, [x + s * 20, y + 60, z], [x + s * 40, y + 120, z], 30)
  }
  for (const [hx, hz] of HEAPS) oreLumps(rng, hx, hz, 0, 30, 8, beams, 12)
}
