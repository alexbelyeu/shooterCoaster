import { describe, expect, it } from 'vitest'
import { BIOMES } from '@/levels/environments/biomeRegistry'
import { createNoiseTerrain } from '@/levels/environments/shared/terrainMesh'
import { groundOf } from '@/levels/environments/worlds'
import { shippedLevels } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { BIOME_TERRAIN_CONFIGS, createTerrainSurface, sampleTrackPath, TERRAIN_MESH_SEGMENTS } from './terrainNoise'
import { drawnTerrain } from './thinTerrain'

const FULL = 2 * TERRAIN_MESH_SEGMENTS ** 2

const levels = shippedLevels()
  .filter(({ biome }) => !('authoredFloor' in BIOME_TERRAIN_CONFIGS[biome]) || 'thin' in BIOME_TERRAIN_CONFIGS[biome])
  .map(({ id, biome, track }) => {
    const curve = createTrackCurve(track)
    const samples = sampleTrackPath((t) => curve.getPointAt(t))
    const heightFn = groundOf(biome, BIOMES[biome], samples)
    return { id, biome, samples, heightFn, size: BIOME_TERRAIN_CONFIGS[biome].meshSize, ...drawnTerrain(biome, heightFn, samples) }
  })
const thinned = levels.filter((l) => l.index)

describe('the thinned ground (#2904)', () => {
  it('is levels 2, 4 and 10, each at least 10,000 triangles lighter', () => {
    expect(thinned.map((l) => l.id)).toEqual(['level2', 'level4', 'level10'])
    for (const { id, index } of thinned) expect(index!.length / 3, id).toBeLessThanOrEqual(FULL - 10_000)
  })

  describe.each(thinned)('$id', ({ biome, samples, heightFn, size, surface, index }) => {
    const cell = size / TERRAIN_MESH_SEGMENTS
    const position = createNoiseTerrain(BIOMES[biome].colorRamp, surface, size, TERRAIN_MESH_SEGMENTS, index).attributes.position
    const corners = Array.from({ length: index!.length / 3 }, (_, t) => [0, 1, 2].map((k) => index![t * 3 + k]))

    it('has no cracks: every edge inside it is two triangles meeting, and they cover it once, face up', () => {
      const edges = new Set<string>()
      let area = 0
      let twice = 0
      let down = 0
      for (const [a, b, c] of corners) {
        for (const [from, to] of [[a, b], [b, c], [c, a]]) {
          if (edges.has(`${from}>${to}`)) twice++
          edges.add(`${from}>${to}`)
        }
        const up =
          (position.getZ(b) - position.getZ(a)) * (position.getX(c) - position.getX(a)) -
          (position.getX(b) - position.getX(a)) * (position.getZ(c) - position.getZ(a))
        if (up <= 0) down++
        area += up / 2
      }
      expect([twice, down]).toEqual([0, 0])
      expect(area / size ** 2).toBeCloseTo(1, 6)
      const onRim = (v: number) => Math.abs(position.getX(v)) > size / 2 - 1 || Math.abs(position.getZ(v)) > size / 2 - 1
      const open = [...edges].filter((edge) => {
        const [from, to] = edge.split('>').map(Number)
        return !edges.has(`${to}>${from}`) && !(onRim(from) && onRim(to))
      })
      expect(open).toEqual([])
    })

    it('is drawn at the height everything stands on', () => {
      let off = 0
      for (const [a, b, c] of corners) {
        for (const [u, v, w] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.8, 0.1, 0.1]]) {
          const at = (get: (i: number) => number) => get(a) * u + get(b) * v + get(c) * w
          const drawn = at((i) => position.getY(i))
          off = Math.max(off, Math.abs(drawn - surface(at((i) => position.getX(i)), at((i) => position.getZ(i)))))
        }
      }
      expect(off).toBeLessThan(0.01)
    })

    it('keeps the ground near the rails as it was', () => {
      const full = createTerrainSurface(heightFn, size)
      let off = 0
      for (let i = 0; i < samples.length; i += 5) {
        for (let r = 0; r <= 10 * cell; r += cell / 2) {
          for (let k = 0; k < 8; k++) {
            const x = samples[i].x + r * Math.cos((k * Math.PI) / 4)
            const z = samples[i].z + r * Math.sin((k * Math.PI) / 4)
            off = Math.max(off, Math.abs(surface(x, z) - full(x, z)))
          }
        }
      }
      expect(off).toBeLessThan(1e-6)
    })
  })
})
