import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getAllLevels } from '@/levels/LevelRegistry'
import { scoreLimits } from '@/levels/scoreLimits'
import { NIGHT_SIGHT } from '@/levels/scoring'
import { rareSight as rareArctic } from '../biomes/arctic/rareSight'
import { rareSight as city } from '../biomes/city/rareSight'
import { rareSight as rareGym } from '../biomes/gym/rareSight'
import { rareSight as mine } from '../biomes/mine/rareSight'
import { rareSight as rareThemePark } from '../biomes/themePark/rareSight'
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
import { nightSightOut, rareSightOut, runSight, visitShare } from './nightSight'

const SIGHTS = { arctic, desert, gym, jungle, ocean, sky, themePark, volcanic }
const RARE = { arctic: rareArctic, city, gym: rareGym, mine, themePark: rareThemePark }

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
    const alone = { ...level, rareSight: undefined }
    expect(scoreLimits(alone).maxScore - scoreLimits({ ...alone, nightDescription: undefined }).maxScore).toBe(NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score * 5)
  })

  it.each([...Object.entries(SIGHTS), ...Object.entries(RARE)])('%s: moves all through its visit, with no jump', (_, sight) => {
    const mesh = new THREE.Object3D()
    const last = new THREE.Vector3()
    for (let k = 0; k <= 1; k += 0.02) {
      sight.pose(mesh, k)
      if (k > 0) expect(mesh.position.distanceTo(last)).toBeLessThan(sight.radius)
      last.copy(mesh.position)
    }
  })
})

describe('a rare visitor (#2561)', () => {
  const seeds = Array.from({ length: 1000 }, (_, i) => i)
  const out = (from: number) => seeds.filter((s) => rareSightOut('campaign', from + s, true)).length / seeds.length

  it('comes on about one ride in four, the same for a seed every time', () => {
    for (const from of [0, 1_798_146_000_000 % 2 ** 32]) {
      expect(out(from)).toBeGreaterThan(0.2)
      expect(out(from)).toBeLessThan(0.3)
      expect(out(from)).toBe(out(from))
    }
  })

  it("never comes on a player's first ride of the world, nor outside the campaign", () => {
    expect(seeds.some((s) => rareSightOut('campaign', s, false))).toBe(false)
    for (const mode of ['daily', 'bossRush', 'grandTour']) expect(seeds.some((s) => rareSightOut(mode, s, true)), mode).toBe(false)
  })

  it.each(getAllLevels())('$id: a Night Ride has only the night\'s own sight, a day ride only the rare visitor (#2624)', async ({ biome }) => {
    const { world } = await WORLD_CHUNKS[biome]()
    for (const rareOut of [true, false]) {
      expect(runSight(world, 'campaign', true, rareOut)).toEqual({ sight: world.nightSight, out: true })
      expect(runSight(world, 'campaign', false, rareOut)).toEqual({ sight: world.rareSight, out: rareOut })
    }
    if (world.rareSight) expect(world.rareSight).not.toBe(world.nightSight)
  })

  it.each(getAllLevels())('$id allows its bonus on the server where its world has one', async (level) => {
    const { world } = await WORLD_CHUNKS[level.biome]()
    expect(!!level.rareSight).toBe(!!world.rareSight)
    if (!world.rareSight) return
    const alone = { ...level, nightDescription: undefined }
    expect(scoreLimits(alone).maxScore - scoreLimits({ ...alone, rareSight: undefined }).maxScore).toBe(NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score * 5)
  })

  it.each(Object.entries(RARE))('%s: stays over 3 s and is gone before the boss', (biome, sight) => {
    const level = getAllLevels().find((l) => l.biome === biome)!
    expect(sight.visits.length).toBeLessThanOrEqual(NIGHT_SIGHT.maxVisits)
    expect(sight.seconds).toBeGreaterThan(3)
    for (const { from } of sight.visits) expect(from + sight.seconds).toBeLessThan(level.boss!.at)
  })
})
