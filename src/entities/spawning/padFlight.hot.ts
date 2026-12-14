import type { Vec3 } from '@/utils/vec3'

/**
 * A crash pad's rats (#1394, level 6): the biome's seats (`BiomeDefinition.pads`, the gym's `crashPads.ts`), the one the
 * spawner hands each seated member (`EnemyProps.pad`), and its flight off the pad. `flipAt` runs every frame: allocation-free
 * (`sc/no-hot-path-alloc`).
 */

/** A rat's flight off its pad: from `from`, launched at `v` under `gravity` (world units / s²), landing `airtime` s later. */
export interface PadFlight {
  from: Vec3
  v: Vec3
  gravity: number
  airtime: number
}

/** One crash pad seat (`BiomeDefinition.pads`, `EnemyProps.pad`): the flight off it, and whether its pad is open yet this run. */
export interface CrashPad {
  flight: PadFlight
  opened: () => boolean
}

/** Where a flight is `t` seconds after its pad opened, into `out`; true once it has landed (`out` is then its landing spot). */
export function flipAt(f: PadFlight, t: number, out: Vec3): boolean {
  const s = Math.min(t, f.airtime)
  out.x = f.from.x + f.v.x * s
  out.y = f.from.y + f.v.y * s - (f.gravity * s * s) / 2
  out.z = f.from.z + f.v.z * s
  return t >= f.airtime
}
