import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getTrackDimensions } from './trackDimensions'
import { getTunnelDims } from './setPieces'
import { carPart } from './carLivery'
import { mergePainted } from '@/levels/environments/shared/paintedParts'
import { EAVE, EXIT, STATION_BEHIND, STATION_EYES, stationParts, stationTint, type StationDressing } from './stationGeometry'

const dims = getTrackDimensions({ scalar: 20 })
const tint = stationTint([0.25, 0.44, 0.63], [0.19, 1, 0.84])
const fairVertices = mergePainted(stationParts(tint)).attributes.position.count
const dressings = Object.entries(import.meta.glob<StationDressing>('../levels/environments/biomes/*/station.ts', { import: 'station', eager: true }))
  .map(([path, dressing]) => [path.split('/')[4], dressing] as const)

describe.each([['the fair', undefined], ...dressings] as const)('station at GO (#2034), dressed by %s', (_, dressing) => {
  const station = mergePainted(stationParts(tint, false, dressing))
  const { position, color } = station.attributes

  it('stays where it was: its platforms run STATION_EYES eye heights, most of them behind the car', () => {
    station.computeBoundingBox()
    const box = station.boundingBox!
    const length = STATION_EYES
    expect(box.max.z - box.min.z).toBeGreaterThanOrEqual(length)
    expect(box.min.z).toBeLessThanOrEqual(-length * STATION_BEHIND)
    expect(box.min.z).toBeGreaterThan(-length * STATION_BEHIND - 0.4)
    expect(box.max.z).toBeLessThan(length * (1 - STATION_BEHIND) + 0.4)
  })

  it('keeps the car’s lane clear: over the rails nothing hangs lower than the eaves', () => {
    const lane = dims.railGauge / dims.eyeHeight + 0.2
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) < lane) expect(position.getY(i)).toBeGreaterThan(EAVE - 0.1)
    }
  })

  it('keeps the exit as open as its awning’s front edge leaves it, seen from the seat (#2768)', () => {
    const front = 3.375
    const half = dims.railGauge / dims.eyeHeight + 1.7
    const edge = (x: number) => (Math.abs(x) > half ? EAVE - 0.2 : EAVE + 0.7 * (1 - Math.abs(x) / half) - 0.05)
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
      if (y < 2.1 || z < 0.5 || z > front - 0.01 || Math.abs(x) < 0.85) continue
      const post = Math.abs(Math.abs(x) - (half - 0.3)) < 0.1 && z > 2.5 && z < 2.9
      const toFront = front / z
      if (!post) expect(1 + (y - 1) * toFront, `${x} ${y} ${z}`).toBeGreaterThan(edge(x * toFront))
    }
  })

  it('hangs its awning inside a lava tube’s rock (level 5)', () => {
    const tube = getTunnelDims(dims.trackScale)
    const { position: p } = mergePainted(stationParts(tint, true, dressing)).attributes
    let highest = 0
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 1.5 || Math.abs(p.getX(i)) > 1.2) continue
      highest = Math.max(highest, p.getY(i))
      expect(Math.hypot(p.getX(i), p.getY(i) - tube.centreUp / dims.eyeHeight)).toBeLessThan(tube.radius / dims.eyeHeight)
    }
    expect(highest).toBeGreaterThan(2)
  })

  it('stands nothing on the platforms as high as the rider’s eye but the posts', () => {
    const post = dims.railGauge / dims.eyeHeight + 1.4
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 2 && Math.abs(Math.abs(position.getX(i)) - post) > 0.1) expect(position.getY(i)).toBeLessThan(0.8)
    }
  })

  it('lights itself: its lamps fall on the platforms and under the awning, not on its outside; the exit’s bulbs are marked', () => {
    const { normal } = station.attributes
    let [floor, ceiling, outside] = [0, 0, 0]
    const bulbs = { running: 0, exit: 0 }
    for (let i = 0; i < color.count; i++) {
      const light = color.getW(i)
      if (light >= EXIT) bulbs.exit++
      else if (light < 0) bulbs.running++
      else if (normal.getY(i) > 0.9 && position.getY(i) < 0) floor = Math.max(floor, light)
      else if (normal.getY(i) < -0.9 && position.getY(i) > EAVE) ceiling = Math.max(ceiling, light)
      else if (normal.getY(i) > 0.9 && position.getY(i) > EAVE + 0.02) outside = Math.max(outside, light)
    }
    expect(floor).toBeGreaterThan(0.3)
    expect(ceiling).toBeGreaterThan(0.3)
    expect(outside).toBeLessThan(0.05)
    expect(bulbs.running).toBeGreaterThan(bulbs.exit)
    expect(bulbs.exit).toBeGreaterThan(0)
  })

  it('wears the world’s colour', () => {
    let tinted = 0
    for (let i = 0; i < color.count; i++) {
      if (Math.abs(color.getX(i) - tint.r) + Math.abs(color.getY(i) - tint.g) + Math.abs(color.getZ(i) - tint.b) < 1e-4) tinted++
    }
    // A tenth of the undressed station: what a world adds is in its own colours.
    expect(tinted).toBeGreaterThan(fairVertices / 10)
  })
})

describe('a world’s own things on the platforms (#2860)', () => {
  const colours = (dressing?: StationDressing) => {
    const { color } = mergePainted(stationParts(tint, false, dressing)).attributes
    return new Set(Array.from({ length: color.count }, (_, i) => new THREE.Color(color.getX(i), color.getY(i), color.getZ(i)).getHexString()))
  }

  it('dresses the ocean, the gym and Sky Harbour', () => {
    expect(dressings.map(([world]) => world)).toEqual(expect.arrayContaining(['ocean', 'gym', 'sky']))
  })

  it.each(dressings)('%s takes the counter away, and stands its things on the platforms', (_, dressing) => {
    expect(colours()).toContain('d9301f')
    expect(colours(dressing)).not.toContain('d9301f')
    const { position } = mergePainted(dressing.map((part) => carPart(part))).attributes
    expect(position.count / 3).toBeLessThanOrEqual(4000)
    let [near, far, low] = [Infinity, 0, Infinity]
    for (let i = 0; i < position.count; i++) {
      near = Math.min(near, Math.abs(position.getX(i)))
      far = Math.max(far, Math.abs(position.getX(i)))
      low = Math.min(low, position.getY(i))
    }
    expect(near).toBeGreaterThan(0.5)
    expect(far).toBeLessThan(1.95)
    expect(low).toBeGreaterThan(-0.4)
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
