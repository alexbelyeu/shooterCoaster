import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { world } from '@/testing/placementWorlds'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createRng } from '@/utils/rng'
import { ORBITS, orbitPoint, placeOrbit } from './swimOrbit'
import { indexAhead, trackPoint } from './riderView'
import { formationSlots } from './formations'
import { placeFormationWave } from './formationWave'
import { clearOfKeepOff } from './placementBounds'
import { WATER_DEPTH } from './enemyPlacement'

describe('level3 shark orbits (#356, #922)', () => {
  const { level, table, groundFn, rideFor, keepOff, bounds } = world(shippedLevels().find((l) => l.id === 'level3')!)
  // Its shark lines, alternating sides of the glass tunnel (#1186), each placed where the rider is when it arrives.
  const sharkWaves = level.enemies.filter((w) => w.type === 'shark')
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  const band = ORBITS.shark!
  const index = buildTrackIndex(table)

  it('the ocean keeps its sea stacks and rocks off', () => {
    expect(keepOff.length).toBeGreaterThan(10)
  })

  it('every circle stays clear of the rails, out of the stacks and rocks, and over open water', () => {
    const bad: string[] = []
    for (const wave of sharkWaves) {
      const riderIndex = indexAhead(table, 0, riddenAt(profile, wave.spawnDelay!))
      const camera = trackPoint(table, riderIndex)
      for (const seed of [1337, 1, 2, 3, 4, 5]) {
        const slots = formationSlots('line', wave.count, createRng(seed))
        const placed = placeFormationWave({ table, riderIndex, camera, formation: 'line', origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride: rideFor(wave), bounds })
        placed.forEach(({ position: p }, i) => {
          const orbit = placeOrbit(p, band, { index, keepOff, groundFn }, createRng(seed * 977 + i))
          expect(orbit.radius).toBeGreaterThanOrEqual(band.tight)
          expect(orbit.radius).toBeLessThanOrEqual(band.radiusMax)
          // Finer than the placement samples it.
          for (let k = 0; k < 96; k++) {
            const q = orbitPoint(p, orbit, (k / 96) * Math.PI * 2)
            const why = index.near(q.x, q.z, band.clearance - 2) ? 'rails'
              : !clearOfKeepOff({ x: q.x, y: 0, z: q.z }, keepOff, -2) ? 'stack'
                : groundFn(q.x, q.z) >= WATER_DEPTH + 1 ? 'shore' : null
            if (why) {
              bad.push(`seed ${seed} wave at ${wave.spawnDelay} s shark ${i}: ${why}`)
              break
            }
          }
        })
      }
    }
    expect(bad).toEqual([])
  })
})
