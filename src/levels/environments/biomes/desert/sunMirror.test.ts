import { describe, expect, it } from 'vitest'
import { PYRAMID_BASE_SIZE } from '../../landmarkDimensions'
import { PYRAMID } from './landmarks'
import { BEAM, MIRROR_AIM, MIRROR_CENTRE, PASSAGE, SUN_MIRROR, pyramidToWorld } from './sunMirror'
import { mirrorOpen, sunBeam as writeBeam } from './sunMirror.hot'

const sunBeam = (age: number) => writeBeam(age, { swing: 0, reach: 0, glow: 0 })

describe('the sun mirror (#1362)', () => {
  it('stands on the ledge in front of the west face, beside the doorway and clear of the car', () => {
    expect(SUN_MIRROR.x).toBeGreaterThan(-PYRAMID_BASE_SIZE / 2 + SUN_MIRROR.radius / 2)
    // Its disc swings round its mast clear of the passage's tier.
    expect(SUN_MIRROR.x + SUN_MIRROR.radius + 3).toBeLessThan(-PASSAGE.half)
    // Clear of the doorway (the car rides its middle) by more than the disc's reach.
    expect(SUN_MIRROR.z - SUN_MIRROR.hitRadius).toBeGreaterThan(PASSAGE.halfWidth)
    expect(MIRROR_CENTRE.y).toBeGreaterThan(PASSAGE.floor)
  })

  it('faces west at the rider turned away, and the doorway once lit', () => {
    const face = (a: number) => ({ x: -Math.cos(a), z: Math.sin(a) })
    expect(face(MIRROR_AIM.away).x).toBeCloseTo(-1)
    const lit = face(MIRROR_AIM.lit)
    const to = { x: -PASSAGE.half - SUN_MIRROR.x, z: -SUN_MIRROR.z }
    const len = Math.hypot(to.x, to.z)
    expect(lit.x).toBeCloseTo(to.x / len)
    expect(lit.z).toBeCloseTo(to.z / len)
  })

  it('is dark until it is hit, then swings round and lights the passage end to end', () => {
    expect(sunBeam(-1)).toEqual({ swing: 0, reach: 0, glow: 0 })
    expect(sunBeam(0).glow).toBe(0)
    const ages = Array.from({ length: 41 }, (_, i) => (i / 40) * (BEAM.swingS + BEAM.reachS + 0.5))
    const beams = ages.map(sunBeam)
    expect(beams.every((b, i) => i === 0 || (b.reach >= beams[i - 1].reach && b.glow >= beams[i - 1].glow))).toBe(true)
    const done = sunBeam(BEAM.swingS + BEAM.reachS)
    expect(done).toEqual({ swing: expect.closeTo(1, 6), reach: 1, glow: 1 })
  })

  it("writes the beam into the caller's object, so a frame allocates nothing, and clears it when dark", () => {
    const out = { swing: 0, reach: 0, glow: 0 }
    expect(writeBeam(BEAM.swingS + BEAM.reachS, out)).toBe(out)
    expect(out.glow).toBe(1)
    writeBeam(-1, out)
    expect(out).toEqual({ swing: 0, reach: 0, glow: 0 })
  })

  it('takes a shot only until the car reaches the doorway', () => {
    expect(mirrorOpen(0.1, 0.2)).toBe(true)
    expect(mirrorOpen(0.2, 0.2)).toBe(false)
  })

  it("puts the Pyramid's frame in the world where the Pyramid stands", () => {
    const origin = pyramidToWorld({ x: 0, y: 5, z: 0 }, 100)
    expect(origin.x).toBeCloseTo(PYRAMID.x)
    expect(origin.z).toBeCloseTo(PYRAMID.z)
    expect(origin.y).toBe(105)
  })
})
