import { describe, expect, it } from 'vitest'
import { deltaE } from '@/entities/enemies/colourVision'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { trackExtent } from '../../shared/trackScatter'
import { layoutCity, type NeonSign } from './cityLayout'
import { NEON_RGB, neonGeometry } from './cityNeon'
import { GLYPHS } from './signGlyphs'

/** The picture each face of the box of `sign` starts with, -1 for none. */
function faces(sign: Partial<NeonSign>): number[] {
  const { aNeon } = neonGeometry([{ x: 0, y: 0, z: 0, w: 3, h: 100, d: 24, yaw: 0, color: 'magenta', ...sign }], true).attributes
  return [0, 1, 2, 3, 4, 5].map((face) => Math.floor(aNeon.getZ(face * 6)))
}

describe('the city signs (#2767)', () => {
  it('have at least eight designs, one for each picture but the last', () => {
    expect(new Set(GLYPHS).size - 1).toBeGreaterThanOrEqual(8)
  })

  it('show pictures on both sides of a blade', () => {
    expect(faces({})).toEqual([0, 0, -1, -1, -1, -1])
  })

  it('show pictures on the front of a band, not on its sides', () => {
    expect(faces({ w: 80, h: 12, d: 2 })).toEqual([-1, -1, 0, 0, 0, 0])
  })

  it('keep off the cyan of the drones and the red-orange of the Helicopter', () => {
    const table = buildArcTable(createTrackCurve(shippedLevel('level7').track))
    for (const { color } of layoutCity(table, trackExtent(table)).signs) {
      expect(deltaE(NEON_RGB[color], 0x2ee8ff)).toBeGreaterThan(0.2)
      expect(deltaE(NEON_RGB[color], 0xff3a1a)).toBeGreaterThan(0.15)
    }
  })
})
