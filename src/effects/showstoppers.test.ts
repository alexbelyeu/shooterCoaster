import { describe, expect, it } from 'vitest'
import { Euler, Quaternion, Vector3 } from 'three'
import { createRng } from '@/utils/rng'
import { CHUNKS_PER_SLOT, DUST_PER_SLOT, GLOW_PER_SLOT, particleSet, placeInFigure, polar, type DeathLayer } from './deathStyles'
import { showstopper as arctic } from './worldDeathStyles/arctic'
import { showstopper as city } from './worldDeathStyles/city'
import { showstopper as desert } from './worldDeathStyles/desert'
import { showstopper as gym } from './worldDeathStyles/gym'
import { showstopper as jungle } from './worldDeathStyles/jungle'
import { showstopper as mine } from './worldDeathStyles/mine'
import { showstopper as ocean } from './worldDeathStyles/ocean'
import { showstopper as sky } from './worldDeathStyles/sky'
import { showstopper as themePark } from './worldDeathStyles/themePark'
import { showstopper as volcanic } from './worldDeathStyles/volcanic'

const CAPS = { glow: GLOW_PER_SLOT, chunks: CHUNKS_PER_SLOT, dust: DUST_PER_SLOT }
const WORLDS: Record<string, readonly DeathLayer[]> = { themePark, desert, ocean, arctic, volcanic, gym, city, jungle, sky, mine }

describe.each(Object.entries(WORLDS))("%s's Showstopper", (_, layers) => {
  it('takes at most three pool slots, each layer whole', () => {
    expect(layers.length).toBeLessThanOrEqual(3)
    for (const l of layers) expect(l.count).toBeLessThanOrEqual(CAPS[particleSet(l)])
  })

  it('never blooms past what a bright world can show', () => {
    for (const l of layers) if (l.shape !== 'chunk') expect(l.glow).toBeLessThanOrEqual(1.5)
  })

  it("draws its figure about as wide as the blast's circle", () => {
    const rng = createRng(3)
    const reach = layers.flatMap((l) => {
      const form = l.form
      if (!form) return []
      return Array.from({ length: l.count }, (_, p) => {
        const a = rng() * Math.PI * 2
        const v = { x: Math.cos(a), y: Math.sin(a), z: 0 }
        form(p, rng, v)
        return Math.hypot(v.x, v.y, v.z)
      })
    })
    expect(Math.max(...reach)).toBeGreaterThan(0.75)
    expect(Math.max(...reach)).toBeLessThan(1.7)
  })
})

describe('polar', () => {
  it('places a particle and rolls it to point outward, plus its lean', () => {
    const v = { x: 0, y: 0, z: 0.2 }
    expect(polar(v, 2, Math.PI / 2, 0.3)).toBeCloseTo(0.3)
    expect([v.x, v.y, v.z].map((n) => Number(n.toFixed(6)))).toEqual([0, 2, 0.2])
  })
})

describe("the desert's dust devil", () => {
  const spread = (face: Quaternion) =>
    desert.flatMap((l) =>
      Array.from({ length: l.count }, (_, p) => {
        const v = new Vector3()
        placeInFigure(l, l.form!, p, createRng(p + 1), v, face)
        return [v.y, Math.hypot(v.x, v.z)]
      }),
    )

  it('stands on its foot, round the axis it turns about, with the camera pitched and banked', () => {
    const leaning = spread(new Quaternion().setFromEuler(new Euler(-0.9, 0.4, 0.7, 'YXZ')))
    expect(leaning).toEqual(spread(new Quaternion()))
    for (const [height, radius] of leaning) expect(radius).toBeCloseTo(0.06 + 0.5 * ((height + 1) / 2) ** 2)
  })
})

describe('placeInFigure', () => {
  it('turns a figure that does not swirl to the rider', () => {
    const v = new Vector3()
    const face = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
    const up: DeathLayer = { ...desert[0], swirl: undefined }
    placeInFigure(up, (_, __, at) => polar(at, 1, Math.PI / 2), 0, () => 0, v, face)
    expect(v.z).toBeCloseTo(1)
  })
})
