import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getAllLevels } from '@/levels/LevelRegistry'
import { scoreLimits } from '@/levels/scoreLimits'
import { NIGHT_SIGHT } from '@/levels/scoring'
import { nightSight as arctic } from '../biomes/arctic/nightSight'
import { nightSight as desert } from '../biomes/desert/nightSight'
import { nightSight as gym } from '../biomes/gym/nightSight'
import { nightSight as jungle } from '../biomes/jungle/nightSight'
import { nightSight as ocean } from '../biomes/ocean/nightSight'
import { nightSight as sky } from '../biomes/sky/nightSight'
import { nightSight as themePark } from '../biomes/themePark/nightSight'
import { nightSight as volcanic } from '../biomes/volcanic/nightSight'
import { hasNightRide } from '../nightPreset'
import { WORLD_CHUNKS } from '../worlds'
import { nightSightOut, visitShare } from './nightSight'

const SIGHTS = { arctic, desert, gym, jungle, ocean, sky, themePark, volcanic }

describe('what comes out only after dark (#2510)', () => {
  it('comes out on a campaign Night Ride alone', () => {
    expect(nightSightOut('campaign', true)).toBe(true)
    expect(nightSightOut('campaign', false)).toBe(false)
    for (const mode of ['daily', 'bossRush', 'grandTour']) {
      expect(nightSightOut(mode, true), mode).toBe(false)
      expect(nightSightOut(mode, false), mode).toBe(false)
    }
  })

  it('runs a visit from 0 at its start to 1 at its end', () => {
    expect([9, 10, 12, 14, 15].map((t) => visitShare(t, 10, 4))).toEqual([-0.25, 0, 0.5, 1, 1.25])
  })

  it.each(getAllLevels())('$id says on its night board what its world has, and only then', async ({ biome, nightDescription }) => {
    const { world } = await WORLD_CHUNKS[biome]()
    expect(!!nightDescription).toBe(!!world.nightSight)
    if (world.nightSight) expect(hasNightRide(biome)).toBe(true)
  })

  it.each(Object.entries(SIGHTS))('%s: comes at least twice, for over 2 s, before the boss, within what the server allows', (biome, sight) => {
    const level = getAllLevels().find((l) => l.biome === biome)!
    expect(sight.visits.length).toBeGreaterThanOrEqual(2)
    expect(sight.visits.length).toBeLessThanOrEqual(NIGHT_SIGHT.maxVisits)
    expect(new Set(sight.visits.map((v) => v.from)).size).toBe(sight.visits.length)
    expect(sight.seconds).toBeGreaterThan(2)
    for (const { from } of sight.visits) expect(from + sight.seconds).toBeLessThanOrEqual(level.boss!.at)
    const { maxScore } = scoreLimits(level)
    expect(maxScore - scoreLimits({ ...level, nightDescription: undefined }).maxScore).toBe(NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score * 5)
  })

  it.each(Object.entries(SIGHTS))('%s: moves all through its visit, with no jump', (_, sight) => {
    const mesh = new THREE.Object3D()
    const last = new THREE.Vector3()
    for (let k = 0; k <= 1; k += 0.02) {
      sight.pose(mesh, k)
      if (k > 0) expect(mesh.position.distanceTo(last)).toBeLessThan(sight.radius)
      last.copy(mesh.position)
    }
  })
})
