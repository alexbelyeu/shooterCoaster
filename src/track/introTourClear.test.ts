import { describe, expect, it } from 'vitest'
import { BIOMES, biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { cityObstacles, layoutCity } from '@/levels/environments/biomes/desert/city'
import { levelTrees, tourObstacles } from '@/levels/environments/shared/treePlacement'
import { shippedLevels } from '@/levels/shippedLevels'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain, type DrawnTerrain } from '@/utils/thinTerrain'
import { buildArcTable } from './arcLength'
import { createTrackCurve } from './curves/createTrackCurve'
import { tourPose } from './introCamera.hot'
import { buildIntroTour, obstacleDistance, type TourObstacle } from './introTour'
import { getTrackDimensions } from './trackDimensions'

/** Each level's tour input with the ground as drawn, as `LevelScene` gives it. */
const LEVELS = shippedLevels().map((level) => {
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const { eyeHeight, trackScale } = getTrackDimensions(level.track)
  const biome = BIOMES[level.biome]
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const height = biomeHeightFunction(level.biome, trackSamples)
  const { surface: ground, index }: DrawnTerrain = biome.floorAsDrawn ? { surface: height } : drawnTerrain(level.biome, height, trackSamples)
  const { hero, bounds } = biome
  const obstacles = tourObstacles(biome, ground, table, levelTrees(level.biome, biome, level.environment.treeCount, height, index ? ground : height, table))
  const input = { curve, table, seatT: 0, eyeHeight, trackScale, hero, heroGround: hero.ground ?? ground(hero.x, hero.z), ground, bounds }
  return { id: level.id, input, obstacles }
})

/** Nearer the seat than this (× trackScale) the tour comes down to it. */
const LANDING = 200

/** The least room the flight leaves beside or over any of `obstacles`; below 0 it is inside one. */
function room({ input }: (typeof LEVELS)[number], given: readonly TourObstacle[], obstacles: readonly TourObstacle[]): number {
  const tour = buildIntroTour({ ...input, obstacles: given })
  const pos = { x: 0, y: 0, z: 0 }
  const dir = { x: 0, y: 0, z: 0 }
  let least = Infinity
  for (let i = 0; i <= 1000; i++) {
    tourPose(tour, i / 1000, tour.seat, input.curve.getTangentAt(0), pos, dir)
    for (const o of obstacles) least = Math.min(least, Math.max(obstacleDistance(o, pos.x, pos.z), pos.y - o.top))
  }
  return least
}

describe('the intro tour among tall scenery (#2810)', () => {
  it("flies clear of level 2's minarets, which it flew through without knowing of them", () => {
    const level = LEVELS.find(({ id }) => id === 'level2')!
    const minarets = cityObstacles(layoutCity(level.input.ground, level.input.table))
    expect(room(level, [], minarets)).toBeLessThan(-20)
    expect(room(level, level.obstacles, minarets)).toBeGreaterThan(20)
  })

  it('leaves room round every tree, tower and mesa of every world', () => {
    const rows = LEVELS.map((level) => ({ id: level.id, clear: room(level, level.obstacles, level.obstacles) > 10 }))
    expect(rows).toEqual(rows.map(({ id }) => ({ id, clear: true })))
  })

  it('is told of the tall props of every world but these, which stand none by the flight', () => {
    const none = Object.entries(BIOMES).filter(([, { tall }]) => !tall).map(([biome]) => biome)
    expect(none.sort()).toEqual(['arctic', 'gym', 'jungle', 'mine', 'ocean', 'sky', 'themePark', 'volcanic'])
  })

  it('stays well off the ground on the way round a tower, not only over the line it was pushed off', () => {
    const rows = LEVELS.map(({ id, input, obstacles }) => {
      const tour = buildIntroTour({ ...input, obstacles })
      const pos = { x: 0, y: 0, z: 0 }
      const dir = { x: 0, y: 0, z: 0 }
      let lowest = Infinity
      for (let i = 0; i <= 1000; i++) {
        tourPose(tour, i / 1000, tour.seat, input.curve.getTangentAt(0), pos, dir)
        if (Math.hypot(pos.x - tour.seat.x, pos.z - tour.seat.z) < LANDING * input.trackScale) continue
        lowest = Math.min(lowest, (pos.y - input.ground(pos.x, pos.z)) / input.trackScale)
      }
      return { id, clear: lowest > 24 }
    })
    expect(rows).toEqual(rows.map(({ id }) => ({ id, clear: true })))
  })
})
