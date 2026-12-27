import { describe, expect, it } from 'vitest'
import { BIOMES, biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { cityObstacles, layoutCity } from '@/levels/environments/biomes/desert/city'
import { placeTrees, treeObstacles } from '@/levels/environments/shared/treePlacement'
import { shippedLevels } from '@/levels/shippedLevels'
import { createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { hashString } from '@/utils/rng'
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
  const height = biomeHeightFunction(level.biome, sampleTrackPath((t) => curve.getPointAt(t)))
  const ground = biome.floorAsDrawn ? height : createTerrainSurface(height, getTerrainMeshSize(level.biome))
  const { hero, bounds } = biome
  const trees = biome.trees ? placeTrees(level.environment.treeCount ?? 0, biome.trees, height, table, hashString(`trees:${level.biome}`)) : []
  const obstacles = [...(biome.tall?.(ground, table) ?? []), ...treeObstacles(trees)]
  const input = { curve, table, seatT: 0, eyeHeight, trackScale, hero, heroGround: hero.ground ?? ground(hero.x, hero.z), ground, bounds }
  return { id: level.id, input, obstacles }
})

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
})
