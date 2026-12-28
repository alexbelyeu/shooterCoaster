import { describe, expect, it } from 'vitest'
import type { EnemyWave, WallSurface } from '@/types/level'
import { shippedLevels } from '@/levels/shippedLevels'
import { SCORE_VALUES } from '@/levels/scoring'
import { balloonColour } from '@/levels/barkerCall'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createRng } from '@/utils/rng'
import { ENEMY_RADII } from './enemyRadii'
import { generateEnemies, generateGoldenBalloons, seededSpot } from './waveEnemies'

const trackTable = buildArcTable(createTrackCurve(shippedLevels()[0].track))
const flat = () => 0
const deal = (waves: EnemyWave[], seed = 1, walls: readonly WallSurface[] = []) => generateEnemies(waves, flat, createRng(seed), { trackTable, walls })
const line = (type: EnemyWave['type'], count: number, more: Partial<EnemyWave> = {}): EnemyWave => ({ type, count, formation: 'line', ...more })

describe('generateEnemies', () => {
  it('numbers and colours the enemies in wave order', () => {
    const its = deal([line('balloon', 2), line('crow', 1), line('balloon', 2)])
    expect(its.map((e) => e.id)).toEqual(['enemy-0', 'enemy-1', 'enemy-2', 'enemy-3', 'enemy-4'])
    expect(its.map((e) => e.waveIndex)).toEqual([0, 0, 1, 2, 2])
    expect(its.map((e) => e.colour)).toEqual([0, 1, 2, 3, 4].map(balloonColour))
    expect(its[2]).toMatchObject({ type: 'crow', scoreValue: SCORE_VALUES.crow, radius: ENEMY_RADII.crow, position: null })
  })

  it('deals the same enemies from the same seed, others from another', () => {
    const waves: EnemyWave[] = [line('crow', 3), { type: 'balloon', count: 4 }]
    expect(deal(waves)).toEqual(deal(waves))
    expect(deal(waves).map(seededSpot)).not.toEqual(deal(waves, 2).map(seededSpot))
  })

  it('gives a scatter wave its spots at once and a formation its slots', () => {
    const [scattered, slotted] = deal([{ type: 'balloon', count: 1 }, line('balloon', 1)])
    expect(scattered.position).not.toBeNull()
    expect(slotted.position).toBeNull()
    expect(slotted.slot).not.toBeNull()
  })

  it("puts the searchlight on a spotter wave's first drone and the clutches on the first carriers", () => {
    expect(deal([line('hoverDrone', 3, { spotter: true })]).map((e) => !!e.spotter)).toEqual([true, false, false])
    expect(deal([line('toucan', 3, { carriers: 2 })]).map((e) => e.carries)).toEqual([true, true, false])
  })

  it("adds a shoal's one hunting shark after its fish, scored as a shark", () => {
    const its = deal([line('flyingFish', 3, { shoal: { hunter: { ahead: 300, side: 0, up: 0 } } })])
    expect(its.map((e) => !!e.hunter)).toEqual([false, false, false, true])
    expect(its[3]).toMatchObject({ type: 'shark', scoreValue: SCORE_VALUES.shark, radius: ENEMY_RADII.shark })
  })

  it("brings a repair crew after the bots it mends, on the crew's own slots", () => {
    const its = deal([{ type: 'billboardBot', count: 2, repairCrew: 1 }])
    expect(its.map((e) => [e.type, e.trackside?.crew])).toEqual([['billboardBot', false], ['billboardBot', false], ['repairDrone', true]])
  })

  it.each(['slip', 'surf', 'bridge'] as const)('refuses a %s wave in a world without one', (kind) => {
    expect(() => deal([{ type: 'shark', count: 1, [kind]: true } as EnemyWave])).toThrow(/needs the biome's/)
  })

  it('refuses a roost of anything but bats', () => {
    expect(() => deal([{ type: 'crow', count: 1, roost: true } as EnemyWave])).toThrow(/a roost hangs bats/)
  })
})

it('generateGoldenBalloons deals them apart from the waves, spotted from the start', () => {
  const goldens = generateGoldenBalloons(3, flat, createRng(1), trackTable)
  expect(goldens.map((g) => g.id)).toEqual(['golden-0', 'golden-1', 'golden-2'])
  expect(goldens.every((g) => g.waveIndex === -1 && Number.isFinite(g.position.x))).toBe(true)
})

it('every shipped wave deals an enemy the e2e digest can read a spot off', () => {
  const bad: string[] = []
  const slots = (n: number, rng: () => number) => Array.from({ length: n }, () => ({ a: rng(), b: 0, u: rng(), v: 0 }))
  const stub = { spec: { slots }, slots } as never
  for (const { id, enemies, track, walls } of shippedLevels()) {
    const world = { trackTable: buildArcTable(createTrackCurve(track)), walls, bridge: stub, slip: stub, surf: { slots: (n: number) => Array.from({ length: n }, (_, i) => i) } as never }
    const its = generateEnemies(enemies, flat, createRng(7), world)
    for (const e of its) if (![seededSpot(e).x, seededSpot(e).y, seededSpot(e).z].every(Number.isFinite)) bad.push(`${id} ${e.id}`)
    if (its.length < enemies.reduce((n, w) => n + w.count, 0)) bad.push(`${id} dealt ${its.length}`)
  }
  expect(bad).toEqual([])
})
