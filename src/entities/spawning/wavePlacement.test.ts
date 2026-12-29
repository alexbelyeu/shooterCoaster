import { describe, expect, it } from 'vitest'
import type { EnemyWave, WallSurface } from '@/types/level'
import { shippedLevels } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { createRng } from '@/utils/rng'
import { generateEnemies } from './waveEnemies'
import { rideAheadOfWaves } from './rideAhead'
import { trackPoint } from './riderView'
import { placeWave, type DealtWaves, type Placed, type WaveWorld } from './wavePlacement'

const { track } = shippedLevels()[0]
const trackTable = buildArcTable(createTrackCurve(track))
const flat = () => 0
const WALLS = shippedLevels().find((l) => l.walls?.length)!.walls as readonly WallSurface[]

function deal(waves: EnemyWave[], more: Partial<WaveWorld> = {}, runSeed = 1): DealtWaves {
  const world: WaveWorld = { trackTable, groundFn: flat, trackScale: 1, ...more }
  const enemies = generateEnemies(waves, flat, createRng(runSeed), world)
  return { waves, enemies, rideAhead: rideAheadOfWaves(trackTable, rideModel(track, trackTable), waves, undefined, 1), roosts: new Map(), runSeed, world }
}
const index = 40
const rider = { index, camera: trackPoint(trackTable, index), aspect: 16 / 9, shotSerial: 0 }
const NOBODY = new Map<string, Placed>()
const line = (type: EnemyWave['type'], count: number, more: Partial<EnemyWave> = {}): EnemyWave =>
  ({ type, count, formation: 'line', spawnDelay: 5, formationOrigin: { ahead: 500, side: 0, up: 60 }, ...more })

describe('placeWave', () => {
  it('places its own wave alone, each member once', () => {
    const dealt = deal([line('crow', 2), line('balloon', 3)])
    expect(placeWave(dealt, 1, rider, NOBODY).map(([id]) => id)).toEqual(['enemy-2', 'enemy-3', 'enemy-4'])
  })

  it('flies a formation in, but has a wave live from GO wait in place', () => {
    const entries = (spawnDelay: number) => placeWave(deal([line('balloon', 2, { spawnDelay })]), 0, rider, NOBODY).map(([, p]) => !!p.entry)
    expect(entries(5)).toEqual([true, true])
    expect(entries(0)).toEqual([false, false])
  })

  it("places a shoal's hunter apart from its fish, at its own origin", () => {
    const placed = placeWave(deal([line('flyingFish', 3, { shoal: { hunter: { ahead: 900, side: 200, up: 0 } } })]), 0, rider, NOBODY)
    expect(placed).toHaveLength(4)
    const [fish, hunter] = [placed[0][1].position, placed[3][1].position]
    expect(Math.hypot(fish.x - hunter.x, fish.z - hunter.z)).toBeGreaterThan(200)
  })

  it("hangs a wave's bystanders on the walls beside its members", () => {
    const wave = line('dustBunny', 2, { bystanders: { type: 'climber', count: 2 } })
    const placed = placeWave(deal([wave], { walls: WALLS }), 0, rider, NOBODY)
    expect(placed.map(([id, p]) => [id.split('-')[0], !!p.wall])).toEqual([['enemy', false], ['enemy', false], ['bystander', true], ['bystander', true]])
  })

  it("lines a hard-route wave along the branch's own track", () => {
    const shifted = { ...trackTable, y: trackTable.y.map((y) => y + 5000) }
    const hardRoute = { table: shifted, signT: 0.1, mergeT: 0.9 }
    const heights = (route?: 'hard') => placeWave(deal([line('balloon', 1, { route })], { hardRoute }), 0, rider, NOBODY).map(([, p]) => p.position.y)
    expect(heights('hard')[0] - heights()[0]).toBeGreaterThan(4000)
  })

  it('refuses a wave its world has nothing for', () => {
    const wave = (more: object) => deal([{ type: 'bat', count: 1, spawnDelay: 5, ...more } as EnemyWave])
    expect(() => placeWave(wave({ roost: true }), 0, rider, NOBODY)).toThrow(/needs the biome's roost/)
    expect(() => placeWave(wave({ perch: true }), 0, rider, NOBODY)).toThrow(/needs the biome's perch/)
    expect(() => placeWave(wave({ spill: true }), 0, rider, NOBODY)).toThrow(/needs the biome's spill/)
    expect(() => placeWave(wave({ breakOut: true }), 0, rider, NOBODY)).toThrow(/as many of the biome's slots, not 0/)
  })
})
