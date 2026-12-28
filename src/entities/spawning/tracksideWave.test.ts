import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { RIDER_FRACTIONS, besideTrack, dist, world } from '@/testing/placementWorlds'
import type { ArcTable } from '@/track/arcLength'
import type { Vec3 } from '@/utils/vec3'
import { createRng } from '@/utils/rng'
import { tracksideAhead, tracksideBand, tracksideSlots } from './tracksideSlots'
import { ENEMY_PLACEMENT, WATER_DEPTH, WATER_Y } from './enemyPlacement'
import { indexAhead, trackPoint, trackTangent } from './riderView'
import { placeTracksideWave } from './tracksideWave'
import { ORBITS } from './swimOrbit'
import { NEAR_FIELD, clearOfKeepOff } from './placementBounds'

/** Share of trackside enemies in front of the rider on their approach, on every level (level 6's tight spline too, #543). */
const IN_FRONT_SHARE = 0.85
const tracksideWorlds = shippedLevels().filter((l) => l.enemies.some(besideTrack)).map(world)

/** Horizontal distance from `p` to the nearest rail of the lap. */
function railGap(table: ArcTable, p: Vec3): number {
  let gap = Infinity
  for (let i = 0; i < table.count; i++) gap = Math.min(gap, Math.hypot(p.x - table.x[i], p.z - table.z[i]))
  return gap
}

describe('tracksideSlots', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(tracksideSlots(20, 'ground', createRng(1337))).toEqual(tracksideSlots(20, 'ground', createRng(1337)))
    expect(tracksideSlots(20, 'ground', createRng(1337))).not.toEqual(tracksideSlots(20, 'ground', createRng(1338)))
  })

  it.each(['ground', 'water'] as const)('%s: puts slots on both sides, inside the ahead and lateral bands', (surface) => {
    const band = tracksideBand(surface)
    const slots = tracksideSlots(200, surface, createRng(3))
    expect(slots.some((s) => s.side < 0) && slots.some((s) => s.side > 0)).toBe(true)
    for (const s of slots) {
      expect(s.ahead).toBeGreaterThanOrEqual(band.aheadMin)
      expect(s.ahead).toBeLessThanOrEqual(band.aheadMax)
      expect(Math.abs(s.side)).toBeGreaterThanOrEqual(band.sideMin)
      expect(Math.abs(s.side)).toBeLessThanOrEqual(band.sideMax)
    }
    if (band.near) {
      const nearCount = Math.ceil(slots.length * band.near.share)
      for (const s of slots.slice(0, nearCount)) expect(s.ahead).toBeLessThanOrEqual(band.near.max)
      expect(slots.slice(nearCount).some((s) => s.ahead > band.near!.max)).toBe(true)
    }
  })

  it("a wave's spread widens the far side only (#1059)", () => {
    const { sideMin, sideMax } = tracksideBand('ground')
    const sides = tracksideSlots(200, 'ground', createRng(3), 2).map((s) => Math.abs(s.side))
    expect(Math.min(...sides)).toBeGreaterThanOrEqual(sideMin)
    expect(Math.max(...sides)).toBeGreaterThan(sideMax)
    expect(Math.max(...sides)).toBeLessThanOrEqual(2 * sideMax)
  })
})

/** Arc distance before its slot at which a trackside enemy must be in front of the rider. */
const APPROACH = 600

const groundWorlds = tracksideWorlds.filter((w) => w.level.enemies.some((e) => besideTrack(e) && ENEMY_PLACEMENT[e.type].surface === 'ground'))

describe.each(groundWorlds.map((w) => [w.level.id, w] as const))('%s ground trackside spread', (_id, { level, tableFor, rideFor }) => {
  const waves = level.enemies.filter((w) => besideTrack(w) && ENEMY_PLACEMENT[w.type].surface === 'ground')

  it.each(waves.map((w) => [w.type, w] as const))('%s: slots spread evenly along the stretch the rider covers in the window', (_name, wave) => {
    const table = tableFor(wave)
    const band = tracksideBand('ground')
    const ride = rideFor(wave)
    const aheads = tracksideSlots(wave.count, 'ground', createRng(1337))
      .map((s) => tracksideAhead(table, 'ground', s, ride))
      .sort((a, b) => a - b)
    const start = ride.within?.[0] ?? band.aheadMin
    const end = ride.within?.[1] ?? band.aheadMin + Math.min(ride.window, 0.75 * table.length - band.aheadMin)
    const step = (ride.within ? end - start : Math.max(end, band.aheadMax) - start) / wave.count
    expect(aheads[0]).toBeGreaterThanOrEqual(start)
    expect(aheads[0]).toBeLessThanOrEqual(start + step)
    expect(aheads[aheads.length - 1]).toBeGreaterThanOrEqual(end - step)
    expect(aheads[aheads.length - 1]).toBeLessThanOrEqual(0.75 * table.length)
    for (let i = 1; i < aheads.length; i++) expect(aheads[i] - aheads[i - 1]).toBeLessThanOrEqual(2 * step)
  })
})

describe.each(tracksideWorlds.map((w) => [w.level.id, w] as const))('%s trackside waves', (_id, { level, tableFor, groundFn, rideFor, bounds, keepOff }) => {
  const waves = level.enemies.filter(besideTrack)

  it.each(waves.map((w) => [w.type, w] as const))('%s: ahead of the rider along the track, beside the rails, on its surface, outside the near field, in front on the approach', (_name, wave) => {
    const table = tableFor(wave)
    const { surface } = ENEMY_PLACEMENT[wave.type]
    const band = tracksideBand(surface)
    const slots = tracksideSlots(wave.count, surface, createRng(1337))
    const ride = rideFor(wave)
    let inFront = 0
    let total = 0
    for (const fraction of RIDER_FRACTIONS) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const camera = trackPoint(table, riderIndex)
      const placed = placeTracksideWave({ table, riderIndex, camera, type: wave.type, groundFn, slots, ride, bounds, keepOff })
      expect(placed).toHaveLength(wave.count)
      placed.forEach((p, i) => {
        // Where along the track the slot ended up: the sea search moves a water slot along the band (#356).
        let ahead = tracksideAhead(table, surface, slots[i], ride)
        if (surface === 'water') {
          let lateral = Infinity
          for (let a = band.aheadMin; a <= band.aheadMax; a += 10) {
            const j = indexAhead(table, riderIndex, a)
            const d = Math.hypot(p.x - table.x[j], p.z - table.z[j])
            if (d < lateral) [lateral, ahead] = [d, a]
          }
          expect(lateral).toBeLessThan(band.sideMax + 1)
          // A shark laps a circle through its spot: `sideMin` off every rail of the lap (#922); a jellyfish only off its
          // own stretch's, and may drift nearer another stretch or be pushed out of the near field.
          if (ORBITS[wave.type]) expect(railGap(table, p)).toBeGreaterThan(band.sideMin - 1)
          expect(groundFn(p.x, p.z)).toBeLessThan(WATER_DEPTH)
          expect(p.y).toBe(WATER_Y)
        } else {
          const anchor = indexAhead(table, riderIndex, tracksideAhead(table, surface, slots[i], ride))
          const arc = (table.s[anchor] - table.s[riderIndex] + table.length) % table.length
          expect(arc).toBeGreaterThan((ride.within?.[0] ?? band.aheadMin) - 10)
          expect(arc).toBeLessThan((ride.within?.[1] ?? Math.max(band.aheadMax, band.aheadMin + ride.window)) + 10)
          const lateral = Math.hypot(p.x - table.x[anchor], p.z - table.z[anchor])
          if (lateral > band.sideMax + 1) {
            // A blind approach's spot, out along its look (#494): never inside an interior, off every rail, and off every
            // landmark by as far as the enemy wanders from it (#708: the scorpion's scuttle loop).
            expect(bounds).toBeUndefined()
            expect(railGap(table, p)).toBeGreaterThan(band.sideMin - 1)
            expect(clearOfKeepOff(p, keepOff, ENEMY_PLACEMENT[wave.type].roam ?? 0)).toBe(true)
          } else {
            expect(lateral).toBeGreaterThan(band.sideMin - 1)
          }
          expect(p.y).toBeGreaterThan(groundFn(p.x, p.z))
        }
        expect(dist(p, camera)).toBeGreaterThanOrEqual(NEAR_FIELD - 1e-6)
        const near = indexAhead(table, riderIndex, ahead - APPROACH)
        const nearPoint = trackPoint(table, near)
        const forward = trackTangent(table, near)
        total++
        if ((p.x - nearPoint.x) * forward.x + (p.z - nearPoint.z) * forward.z > 0) inFront++
      })
    }
    expect(inFront / total).toBeGreaterThan(IN_FRONT_SHARE)
  })
})
