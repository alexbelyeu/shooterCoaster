import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { planTimeAt } from '@/track/rideV2.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { boostStrength } from '../../shared/particlePresets'
import { levelWeather, WEATHER_LOOKS } from '../../shared/weatherPulse'
import { CRACK_PATH, fromCrack, layFloes, SHELF } from './shelfBreak'
import { crackFront, FLOE_TOP, floePose, seaReach, shelfFloor, type FloePose } from './shelfBreak.hot'

const level = shippedLevel('level4')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const plan = rideModel(level.track, table).plan!
const samples = sampleTrackPath((t) => curve.getPointAt(t))
const ground = createHeightFunction('arctic', samples)
const floes = layFloes(ground, samples)

/** The car's horizontal path, sampled densely, with the level second it passes each point. */
const ride = Array.from({ length: 6000 }, (_, i) => {
  const p = curve.getPointAt(i / 6000)
  return { x: p.x, z: p.z, second: planTimeAt(plan, (i / 6000) * table.length) }
})

describe('the shelf break (#1384)', () => {
  it('is level 4\'s, its blizzard building from its wave to its peak at the airtime crest, then blowing out', () => {
    expect(level.environment.shelfBreak).toBe(true)
    const weather = levelWeather(level.enemies)!
    expect(weather.kind).toBe('blizzard')
    const { pulse } = WEATHER_LOOKS.blizzard
    const from = weather.wave.spawnDelay!
    const strength = (t: number) => boostStrength(pulse, t - from)
    // At its height through the crest, gone a couple of seconds after
    expect(strength(SHELF.crackAt)).toBe(1)
    expect(from + pulse.riseS).toBeGreaterThanOrEqual(SHELF.crackAt - 2)
    expect(strength(SHELF.crackAt + 3)).toBe(0)
    // It builds: thicker at 24 s than at 18 s
    expect(strength(24)).toBeGreaterThan(0.6)
    expect(strength(24)).toBeGreaterThan(3 * strength(from + 0.5))
  })

  it('lays a field of floes on the shelf, every one clear of the track\'s trestles', () => {
    expect(floes.length).toBeGreaterThan(200)
    let nearest = Infinity
    for (const f of floes) for (const s of samples) nearest = Math.min(nearest, Math.hypot(s.x - f.x, s.z - f.z) - f.r * SHELF.closedScale)
    expect(nearest).toBeGreaterThanOrEqual(SHELF.trackClear)
    const drifted: FloePose = { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 0 }
    let worst = Infinity
    for (const f of floes) {
      for (const t of [SHELF.splitAt + 5, SHELF.splitAt + 17]) {
        floePose(f, t, drifted)
        for (const s of samples) worst = Math.min(worst, Math.hypot(s.x - drifted.x, s.z - drifted.z) - drifted.scale)
      }
    }
    // Adrift, still clear
    expect(worst).toBeGreaterThan(SHELF.trackClear - SHELF.spread - 3)
  })

  it('cracks the whole shelf and opens the sea before the car reaches the floes', () => {
    expect(crackFront(SHELF.crackAt - 0.1)).toBe(0)
    const ran = SHELF.crackAt + SHELF.crackS
    expect(crackFront(ran)).toBeCloseTo(fromCrackLength(), 3)
    let arrives = Infinity
    for (const p of ride) {
      if (p.second < SHELF.crackAt || p.second > arrives) continue
      if (floes.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < f.r + 40)) arrives = p.second
    }
    expect(arrives).toBeGreaterThan(ran)
    // The sea is open round every floe within reach of the crack by the time the car is beside it
    expect(seaReach(arrives)).toBeGreaterThan(0)
    expect(arrives).toBeLessThan(45)
  })

  it('stands the snowmen on the floes once the shelf has broken, and nowhere else', () => {
    const [x, z] = CRACK_PATH[1]
    expect(shelfFloor(SHELF.floorY, x, z, SHELF.splitAt - 0.1)).toBe(SHELF.floorY)
    expect(shelfFloor(SHELF.floorY, x, z, SHELF.splitAt + 1)).toBe(FLOE_TOP)
    expect(shelfFloor(SHELF.floorY, -500, 300, SHELF.splitAt + 1)).toBe(SHELF.floorY)
    expect(shelfFloor(200, x, z, SHELF.splitAt + 1)).toBe(200)
  })

  it('starts each floe whole and moves it off the crack once the sea reaches it', () => {
    const f = floes[Math.floor(floes.length / 2)]
    const pose: FloePose = { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 0 }
    floePose(f, SHELF.splitAt, pose)
    expect(pose.scale).toBeCloseTo(f.r * SHELF.closedScale)
    expect(pose.y).toBe(SHELF.waterY)
    floePose(f, SHELF.splitAt + 20, pose)
    expect(pose.scale).toBeCloseTo(f.r)
    expect(fromCrack(pose.x, pose.z).distance).toBeGreaterThan(f.fromCrack)
  })
})

function fromCrackLength(): number {
  let l = 0
  for (let i = 1; i < CRACK_PATH.length; i++) l += Math.hypot(CRACK_PATH[i][0] - CRACK_PATH[i - 1][0], CRACK_PATH[i][1] - CRACK_PATH[i - 1][1])
  return l
}
