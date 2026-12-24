import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { eyeClearance } from '@/track/elements/headChopper'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import type { TrackParams } from '@/types/level'
import { createRng } from '@/utils/rng'
import { tubeSlots } from '@/track/mirrorMaze'
import { LOOP_BALLOON_SCALE, loopSpan, placeInLoop } from '@/track/loopBalloons'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { BIG_TOPS } from './layout'
import { buildParkRide, PARK_TRACK } from './parkTrack'
import { RIDES } from './parkSpec'

/** The small Ferris wheel as drawn (`FerrisWheel.tsx`): its rim and the gondolas hanging off it, 8 units deep, on flat ground. */
const wheel = RIDES.find((r) => r.kind === 'ferrisWheel' && r.radius === 60)!
const wheelBox = {
  min: { x: wheel.x - wheel.radius - 4, y: 0, z: wheel.z - 6 },
  max: { x: wheel.x + wheel.radius + 4, y: 2 * wheel.radius + 14, z: wheel.z + 6 },
}

// The authored ride and the one the game ships (`parkLevel.ts`, rounded to whole units by `scripts/gen-ride-levels.mjs`):
// a regeneration that rounds the drop under 60° or the near miss out of its band fails here.
describe.each([
  ['as shipped', shippedLevel('level1').track],
  ['as authored', PARK_TRACK],
] as [string, TrackParams][])("level 1's ride (#863), %s", (_name, track) => {
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const plan = rideModel(track, table).plan!
  const eye = getTrackDimensions(track).eyeHeight

  it('lands every storyboard beat on its second', () => {
    expect(plan.landed.length).toBe(track.ride === 'v2' ? track.rideV2?.beats?.length : -1)
    const want = track.ride === 'v2' ? track.rideV2!.beats!.map((b) => b.second) : []
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it('has the kit\'s elements: a station, two lift hills, airtime, the loop, the near miss and the tow', () => {
    const kinds = buildParkRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'slowMotion', 'headChopper', 'verticalLoop', 'tow'] as const) expect(kinds).toContain(k)
    expect(kinds.filter((k) => k === 'liftHill')).toHaveLength(2)
  })

  it('carries the car off the rails on the tow (#1370): slow, steady, high over the park', () => {
    const tow = track.mechanics?.find((m) => m.kind === 'tow')
    if (tow?.kind !== 'tow') throw new Error('no tow')
    const from = tow.from * table.length
    const to = tow.to * table.length
    const speeds: number[] = []
    for (let k = 0; k < plan.distance.length && plan.distance[k] <= to; k++) if (plan.distance[k] >= from) speeds.push(plan.speed[k])
    // About ten seconds, carried at its speed (the plan's warp eases it up from the turn's slower stretch).
    expect(speeds.length / 60).toBeGreaterThan(9)
    expect(Math.min(...speeds)).toBeGreaterThan(0.7 * tow.speed)
    expect(Math.max(...speeds)).toBeLessThan(1.15 * tow.speed)
    let lowest = Infinity
    for (let i = 0; i < table.count; i++) if (table.s[i] >= from && table.s[i] <= to) lowest = Math.min(lowest, table.y[i])
    expect(lowest).toBeGreaterThan(3 * eye)
  })

  it('drops at least 60° off the first lift', () => {
    let steepest = 0
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      const ds = table.s[i] - table.s[i - 1]
      if (ds > 0) steepest = Math.max(steepest, Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)))
    }
    expect((steepest * 180) / Math.PI).toBeGreaterThanOrEqual(60)
  })

  describe('the loop (#2557)', () => {
    const { fromS, toS } = loopSpan(table, 0)
    const all = Array.from({ length: table.count }, (_, i) => ({ s: table.s[i], x: table.x[i], y: table.y[i], z: table.z[i] }))
    const loop = all.filter((p) => p.s >= fromS && p.s <= toS)
    const gap = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

    it('goes right over between 24 and 34 s, 3 s or more of it, upside down at the top', () => {
      const secondAt = (s: number) => plan.distance.findIndex((d) => d >= s) / 60
      expect(secondAt(fromS)).toBeGreaterThan(24)
      expect(secondAt(toS)).toBeLessThan(34)
      expect(secondAt(toS) - secondAt(fromS)).toBeGreaterThan(3)
      const top = loop.reduce((a, b) => (b.y > a.y ? b : a))
      expect(table.ups!.y[all.indexOf(top)]).toBeLessThan(-0.95)
      expect(top.y - loop[0].y).toBeGreaterThan(100)
    })

    it('stands clear of the ground, the rides, the big tops and the ride’s other passes', () => {
      const ground = createTerrainSurface(createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('themePark'))
      for (const p of loop) {
        expect(p.y - ground(p.x, p.z)).toBeGreaterThan(2 * eye)
        for (const r of RIDES) expect(Math.hypot(p.x - r.x, p.z - r.z) - r.radius).toBeGreaterThan(3 * eye)
        for (const t of BIG_TOPS) expect(Math.hypot(p.x - t.x, p.z - t.z) - t.scale * 25).toBeGreaterThan(3 * eye)
      }
      let nearest = Infinity
      for (const p of loop) for (const q of all) if (Math.abs(p.s - q.s) > 150) nearest = Math.min(nearest, gap(p, q))
      expect(nearest).toBeGreaterThan(3 * eye)
    })

    it('hangs its balloons inside it, clear of the rider while they are up', () => {
      const eyes = all.map((p, i) => ({ x: p.x + table.ups!.x[i] * eye, y: p.y + table.ups!.y[i] * eye, z: p.z + table.ups!.z[i] * eye }))
      const waves = shippedLevel('level1').enemies.filter((w) => w.loop)
      expect(waves.map((w) => w.loop)).toEqual(['up', 'down', 'out'])
      for (const seed of [1, 7, 99, 1337]) {
        for (const { loop: leg, count, spawnDelay } of waves) {
          const met = eyes.filter((_, i) => all[i].s > plan.distance[60 * spawnDelay!])
          for (const b of placeInLoop(table, 0, getTrackDimensions(track).trackScale, leg!, tubeSlots(count, createRng(seed)))) {
            expect(Math.min(...met.map((e) => gap(e, b)))).toBeGreaterThan(39 * LOOP_BALLOON_SCALE + 3)
          }
        }
      }
    })
  })

  it('passes the small Ferris wheel close, but clear: the near miss', () => {
    const near = eyeClearance(curve, wheelBox, eye)
    expect(near).toBeGreaterThan(10)
    expect(near).toBeLessThan(4 * eye)
  })
})
