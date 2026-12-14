import type { HeightFunction } from '@/utils/terrainNoise'

/** The highest ground under a footprint: its centre and `reach` out each way along x and z, so a body never cuts into a step. */
export function footprintGround(heightFn: HeightFunction, x: number, z: number, reach: number): number {
  return Math.max(heightFn(x, z), heightFn(x + reach, z), heightFn(x - reach, z), heightFn(x, z + reach), heightFn(x, z - reach))
}
