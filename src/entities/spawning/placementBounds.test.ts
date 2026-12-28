import { describe, expect, it } from 'vitest'
import { BIOMES } from '@/levels/environments/biomeRegistry'
import { dist, world } from '@/testing/placementWorlds'
import { shippedLevels } from '@/levels/shippedLevels'
import { NEAR_FIELD, clampToBounds, outsideNearField } from './placementBounds'

describe('level6: inside the hall', () => {
  const hall = BIOMES.gym.bounds!

  it('the gym has bounds, the hall inset by 40 units', () => {
    expect(world(shippedLevels().find((l) => l.id === 'level6')!).bounds).toBe(hall)
    expect([hall.minX, hall.maxX, hall.minZ, hall.maxZ]).toEqual([-1880, 1880, -920, 920])
  })
})

describe('level10: the cave shell', () => {
  const shell = BIOMES.mine.bounds!.shell!

  it('pulls a point in the rock (the hall box\'s corner, over the roof) back inside, and leaves an inside point alone', () => {
    const b = BIOMES.mine.bounds!
    for (const p of [{ x: b.minX, y: 100, z: b.minZ }, { x: b.maxX, y: b.maxY, z: b.maxZ }, { x: 0, y: 5000, z: 0 }]) {
      expect(shell.inside(p.x, p.y, p.z)).toBe(false)
      shell.pullIn(p)
      expect(shell.inside(p.x, p.y, p.z)).toBe(true)
    }
    const mid = { x: 0, y: 300, z: 0 }
    shell.pullIn(mid)
    expect(mid).toEqual({ x: 0, y: 300, z: 0 })
  })
})

describe('clampToBounds', () => {
  const b = { minX: -10, maxX: 10, minZ: -5, maxZ: 5, maxY: 20 }
  it('holds a point inside the walls and under the roof, and leaves one inside alone', () => {
    expect(clampToBounds({ x: 30, y: 50, z: -9 }, b)).toEqual({ x: 10, y: 20, z: -5 })
    expect(clampToBounds({ x: 1, y: 2, z: 3 }, b)).toEqual({ x: 1, y: 2, z: 3 })
    expect(clampToBounds({ x: 30, y: 50, z: -9 }, undefined)).toEqual({ x: 30, y: 50, z: -9 })
  })
})

describe('outsideNearField', () => {
  it('pushes a point straight out to the near field and leaves far points alone', () => {
    const cam = { x: 10, y: 0, z: 0 }
    const far = { x: 100, y: 0, z: 0 }
    expect(outsideNearField(far, cam)).toBe(far)
    const p = outsideNearField({ x: 20, y: 0, z: 0 }, cam)
    expect(p).toEqual({ x: 10 + NEAR_FIELD, y: 0, z: 0 })
    expect(dist(outsideNearField(cam, cam), cam)).toBeCloseTo(NEAR_FIELD)
  })
})
