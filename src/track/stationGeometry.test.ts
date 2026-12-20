import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getTrackDimensions } from './trackDimensions'
import { mergePainted } from '@/levels/environments/shared/paintedParts'
import { SIGN_BOTTOM, STATION_BEHIND, STATION_EYES, stationParts, stationTint } from './stationGeometry'

const dims = getTrackDimensions({ scalar: 20 })
const eye = dims.eyeHeight
const tint = stationTint([0.25, 0.44, 0.63], [0.19, 1, 0.84])
const station = mergePainted(stationParts(dims, tint))
const position = station.attributes.position
const color = station.attributes.color

describe('station at GO (#2034)', () => {
  it('stays where it was: its platforms run STATION_EYES eyes, most of them behind the car', () => {
    station.computeBoundingBox()
    const box = station.boundingBox!
    const length = eye * STATION_EYES
    expect(box.max.z - box.min.z).toBeGreaterThanOrEqual(length)
    expect(box.min.z).toBeLessThanOrEqual(-length * STATION_BEHIND)
    expect(box.min.z).toBeGreaterThan(-length * STATION_BEHIND - eye * 0.4)
    expect(box.max.z).toBeLessThan(length * (1 - STATION_BEHIND) + eye * 0.4)
  })

  it('keeps the car’s lane clear: over the rails nothing hangs lower than the sign', () => {
    const lane = dims.railGauge + eye * 0.2
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) < lane) expect(position.getY(i)).toBeGreaterThan(eye * SIGN_BOTTOM - eye * 0.1)
    }
  })

  it('wears the world’s colour', () => {
    let tinted = 0
    for (let i = 0; i < color.count; i++) {
      if (Math.abs(color.getX(i) - tint.r) + Math.abs(color.getY(i) - tint.g) + Math.abs(color.getZ(i) - tint.b) < 1e-4) tinted++
    }
    expect(tinted).toBeGreaterThan(color.count / 10)
  })
})

describe('stationTint', () => {
  const luminance = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
  const hue = (c: THREE.Color) => c.getHSL({ h: 0, s: 0, l: 0 }).h

  it('takes the track’s more colourful colour, dark enough for cream stripes beside it', () => {
    const teal = stationTint([0.25, 0.44, 0.63], [0.19, 1, 0.84])
    expect(hue(teal)).toBeCloseTo(hue(new THREE.Color(0.19, 1, 0.84)), 2)
    expect(luminance(teal)).toBeLessThanOrEqual(0.2)
    expect(luminance(stationTint([1, 1, 0], [0.95, 0.93, 0.88]))).toBeLessThanOrEqual(0.2)
  })

  it('gives a grey track the fair’s vermilion', () => {
    expect(stationTint([0.56, 0.56, 0.56], [1, 1, 1]).getHexString()).toBe(new THREE.Color('#d9301f').getHexString())
  })
})
