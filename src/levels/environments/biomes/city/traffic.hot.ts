import { SINK, type Traffic } from './trafficPaths'

/** How deep a car `s` along a run of `length` sits under the road: 0 except within `SINK.length` of either end. */
export function sinkAt(s: number, length: number): number {
  const edge = Math.min(s, length - s)
  return edge >= SINK.length ? 0 : SINK.depth * (1 - Math.max(0, edge) / SINK.length)
}

/** How far car `i` is along its run after `driven` seconds at its speed. */
const along = (run: Float32Array, i: number, driven: number) => (run[i * 3 + 1] + run[i * 3 + 2] * driven) % run[i * 3]

/**
 * Advances the first `count` cars' clocks (`driven`, seconds each has driven) by `dt` at the speed the power lets them
 * (#1406): `lit(x, z)` 1 drives on, 0 stands (Grid Down's blackout, `grid.ts` `litAt`), slowing as the block fades.
 */
export function driveTraffic(traffic: Traffic, count: number, dt: number, driven: Float32Array, lit: (x: number, z: number) => number): void {
  const { start, dir, run } = traffic
  for (let i = 0; i < count; i++) {
    const s = along(run, i, driven[i])
    driven[i] += dt * lit(start[i * 3] + dir[i * 2] * s, start[i * 3 + 2] + dir[i * 2 + 1] * s)
  }
}

/** The first `count` cars, each `driven[i]` seconds along its run, into an instance-matrix array; the car model's nose is +z. */
export function writeTraffic(traffic: Traffic, count: number, driven: Float32Array, out: Float32Array): void {
  const { start, dir, run } = traffic
  for (let i = 0; i < count; i++) {
    const length = run[i * 3]
    const s = along(run, i, driven[i])
    const dx = dir[i * 2]
    const dz = dir[i * 2 + 1]
    const o = i * 16
    // Yaw atan2(dx, dz) about +y: cos = dz, sin = dx
    out[o] = dz
    out[o + 1] = 0
    out[o + 2] = -dx
    out[o + 3] = 0
    out[o + 4] = 0
    out[o + 5] = 1
    out[o + 6] = 0
    out[o + 7] = 0
    out[o + 8] = dx
    out[o + 9] = 0
    out[o + 10] = dz
    out[o + 11] = 0
    out[o + 12] = start[i * 3] + dx * s
    out[o + 13] = start[i * 3 + 1] - sinkAt(s, length)
    out[o + 14] = start[i * 3 + 2] + dz * s
    out[o + 15] = 1
  }
}
