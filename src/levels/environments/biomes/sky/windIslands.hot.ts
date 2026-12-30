import { smoothstep } from '@/utils/ease'

// The loose islands the wind brings down before the Kite Fortress comes (#3143), pure: each drops out of the sky ahead of the
// car and hangs there till it is behind. Each is where an upright phone held one picture for five to seven seconds.
// Timed by the ride's track parameter, so a faster ride meets them at the same bend. Features draws them.

/** `from` to `to` it comes in, by `until` it is behind the car; its turf's middle at (x, y, z), `inX`, `inY`, `inZ` off that at first. */
export const WIND_ISLES = [
  { from: 0.0024, to: 0.0109, until: 0.0515, x: 110, y: 221, z: 153, radius: 66, tall: 0.35, inX: 0, inY: 790, inZ: 90 },
  { from: 0.0523, to: 0.0661, until: 0.1209, x: 296, y: 417, z: -613, radius: 122, tall: 1.78, inX: -46, inY: 1000, inZ: 0 },
  { from: 0.3999, to: 0.448, until: 0.4911, x: -477, y: 299, z: -605, radius: 174, tall: 0.4, inX: -228, inY: 976, inZ: 0 },
  { from: 0.5927, to: 0.6199, until: 0.6907, x: 275, y: 306, z: 783, radius: 286, tall: 0.35, inX: 60, inY: 378, inZ: -68 },
] as const

/** The island in the air with the car at track parameter `t`, its turf's middle into `out`; undefined when there is none. */
export function windIsleAt(out: { x: number; y: number; z: number }, t: number): (typeof WIND_ISLES)[number] | undefined {
  for (const isle of WIND_ISLES) {
    if (t < isle.from || t > isle.until) continue
    const coming = 1 - smoothstep((t - isle.from) / (isle.to - isle.from))
    out.x = isle.x + isle.inX * coming
    out.y = isle.y + isle.inY * coming
    out.z = isle.z + isle.inZ * coming
    return isle
  }
  return undefined
}
