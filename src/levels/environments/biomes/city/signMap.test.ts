import { describe, expect, it } from 'vitest'
import type { NeonSign } from './cityLayout'
import { NEON_RGB } from './cityNeon'
import { signMap } from './cityShaders'

const sign = (over: Partial<NeonSign>): NeonSign => ({ x: 0, y: 50, z: 0, w: 3, h: 60, d: 12, yaw: 0, color: 'cyan', ...over })

/** The texel at (column, row) of the 128-square map. */
function texel(signs: NeonSign[], column: number, row: number): number[] {
  const { data } = signMap(signs).image
  return Array.from((data as Uint8Array).slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 4))
}
const rgb = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255]

describe('signMap (#2357): the neon the wet street mirrors', () => {
  it('holds a sign on a face across x by its half block, with how far along it hangs', () => {
    expect(texel([sign({ x: 130, z: 270, yaw: Math.PI / 2 })], 1, 2)).toEqual([...rgb(NEON_RGB.cyan), 63])
  })

  it('holds one on a face across z half the map on, its axes swapped, wrapping round the middle', () => {
    expect(texel([sign({ x: -30, z: -130, color: 'amber' })], 62, 63)).toEqual([...rgb(NEON_RGB.amber), 191])
  })
})
