import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import type { EnemyWave } from '@/types/level'
import { rideAheadOfWaves } from './rideAhead'

describe('rideAheadOfWaves and tunnel waves (#1369)', () => {
  const level = shippedLevels().find((l) => l.id === 'level1')!
  const table = buildArcTable(createTrackCurve(level.track))
  const speeds = rideModel(level.track, table)
  const { trackScale } = getTrackDimensions(level.track)
  const rides = rideAheadOfWaves(table, speeds, level.enemies, level.boss?.at, trackScale)
  const spread = level.enemies.filter((w) => !w.tunnel && !w.loop)
  const withoutTunnel = rideAheadOfWaves(table, speeds, spread, level.boss?.at, trackScale)

  it('level 1 has a tunnel wave, and it takes no window', () => {
    const tunnel = level.enemies.findIndex((w) => w.tunnel)
    expect(tunnel).toBeGreaterThanOrEqual(0)
    expect(rides[tunnel].seconds).toBe(0)
  })

  it('leaves every other wave the window it has without the tunnel wave (the 13 s wave spreads over 13 to 15 s)', () => {
    const seconds = (rs: typeof rides, waves: readonly EnemyWave[]) => waves.map((w) => rs[waves.indexOf(w)].seconds)
    expect(seconds(rides, level.enemies).filter((_, i) => !level.enemies[i].tunnel && !level.enemies[i].loop)).toEqual(seconds(withoutTunnel, spread))
    const at13 = spread.findIndex((w) => w.spawnDelay === 13)
    expect(withoutTunnel[at13].seconds).toBe(2)
  })
})
