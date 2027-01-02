import { afterEach, describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { planTimeAt } from '@/track/rideV2.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { boostStrength } from '../../shared/particlePresets'
import { levelWeather } from '../../shared/weatherPulse'
import { CLIFFS, CLINGERS, CRACK_LENGTH, CRACK_PATH, fromCrack, laySeracs, layFloes, RAILS_S, RAILS_X, SHELF_BOUNDS } from './shelfBreak'
import * as SHELF from './shelf'
import { auroraDown, brashReach, calve, CALVED, crackDistance, crackFront, floePose, resetCalved, seaLevel, seaReach, seracPose, shelfFloor, STAND_Y, type FloePose } from './shelfBreak.hot'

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
  it('lays the sea only where it has opened: out from the crack, never past its plane (#2666)', () => {
    const [x, z] = CRACK_PATH[1]
    const open = SHELF.splitAt + SHELF.splitS
    expect(seaLevel(x, z, SHELF.splitAt - 0.1)).toBe(-Infinity)
    expect(seaLevel(x + 200, z, SHELF.splitAt + 0.1)).toBe(-Infinity)
    expect(seaLevel(x + 200, z, open)).toBe(SHELF.waterY)
    expect(seaLevel(SHELF_BOUNDS.maxX + 1, z, open)).toBe(-Infinity)
  })

  it('bounds every ravine, floor and walls, and the crack is as long as its path', () => {
    const reach = SHELF.SHELF_RAVINES.map((r) => r.halfWidth + r.wall)
    const edge = (axis: 'x' | 'z', side: 1 | -1) => side * Math.max(...SHELF.SHELF_RAVINES.flatMap((r, i) => [side * r[`a${axis}`] + reach[i], side * r[`b${axis}`] + reach[i]]))
    expect(SHELF_BOUNDS).toEqual({ minX: edge('x', -1), maxX: edge('x', 1), minZ: edge('z', -1), maxZ: edge('z', 1) })
    const [a, b, c] = CRACK_PATH
    expect(CRACK_LENGTH).toBeCloseTo(Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]), 6)
  })

  it('is level 4\'s, its blizzard building from its wave to its peak at the airtime crest, then blowing out', () => {
    expect(level.mechanics?.shelfBreak).toBe(true)
    const weather = levelWeather(level.enemies)!
    expect(weather.kind).toBe('blizzard')
    const { pulse } = weather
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

  it('stands the snowmen and the Yeti in the sea among the floes once it has come in, rising with them', () => {
    const [x, z] = CRACK_PATH[1]
    expect(shelfFloor(SHELF.floorY, x, z, SHELF.splitAt - 0.1)).toBe(SHELF.floorY)
    expect(shelfFloor(SHELF.floorY, x, z, SHELF.splitAt + 1)).toBe(STAND_Y)
    expect(shelfFloor(SHELF.floorY, -500, 300, SHELF.splitAt + 1)).toBe(SHELF.floorY)
    expect(shelfFloor(200, x, z, SHELF.splitAt + 1)).toBe(200)
    // Under the sea's surface, and under the tops of the floes the sea has reached as far from the crack, at every moment:
    // never over the water, never in a floe's slab; and no step a frame (60 fps) that the eye catches as a pop
    const pose: FloePose = { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 0 }
    let over = -Infinity
    let step = 0
    for (const f of floes) {
      let last = SHELF.floorY
      for (let t = SHELF.splitAt - 0.5; t < SHELF.splitAt + SHELF.splitS + 2; t += 1 / 60) {
        const stand = shelfFloor(SHELF.floorY, f.x, f.z, t)
        floePose({ ...f, phase: -Math.PI / 2 - 0.9 * t }, t, pose)
        over = Math.max(over, stand - (pose.y + SHELF.floeThickness / 2))
        step = Math.max(step, Math.abs(stand - last))
        last = stand
      }
      expect(Math.abs(crackDistance(f.x, f.z) - f.fromCrack)).toBeLessThan(1e-9)
    }
    expect(over).toBeLessThan(0)
    expect(STAND_Y).toBeLessThan(SHELF.waterY)
    expect(step).toBeLessThan(0.1)
  })

  it('starts each floe whole and moves it off the crack once the sea reaches it', () => {
    const f = floes[Math.floor(floes.length / 2)]
    const pose: FloePose = { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 0 }
    floePose(f, SHELF.splitAt, pose)
    expect(pose.scale).toBeCloseTo(f.r * SHELF.closedScale)
    // Its top just over the snow until the sea comes in, then afloat
    expect(pose.y + SHELF.floeThickness / 2).toBeCloseTo(SHELF.floorY + 2)
    floePose(f, SHELF.splitAt + 20, pose)
    expect(pose.scale).toBeCloseTo(f.r)
    expect(pose.y).toBeGreaterThan(SHELF.waterY - 0.5)
    expect(fromCrack(pose.x, pose.z).distance).toBeGreaterThan(f.fromCrack)
  })
})

describe('the Yeti brings his valley down (#2512)', () => {
  const pose: FloePose = { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 0 }
  const seracs = laySeracs()
  afterEach(() => { CALVED.fill(Infinity) })

  it('keeps the falls until the run or level resets them, not when the boss leaves', () => {
    calve(0, 42, true)
    expect(CALVED).toEqual([42, 42, 42])
    // the Yeti unmounting touches nothing here; only resetCalved stands the ice back up
    expect(auroraDown(60)).toBe(1)
    resetCalved()
    expect(CALVED).toEqual([Infinity, Infinity, Infinity])
  })

  it('stands the cliffs clear of the rails, and each one until its own fall', () => {
    for (const s of seracs) {
      expect(Math.min(...samples.map((p) => Math.hypot(p.x - s.x, p.z - s.z))) - s.r).toBeGreaterThan(SHELF.trackClear)
      expect(seracPose(s, 60, pose).y).toBeGreaterThan(SHELF.waterY)
    }
    calve(0, 42.5)
    calve(0, 44)
    expect(CALVED).toEqual([42.5, Infinity, Infinity])
    for (const s of seracs) {
      seracPose(s, 45, pose)
      expect(pose.y + s.height / 2 < SHELF.waterY).toBe(s.fall === 0)
    }
    expect(brashReach(1, 45)).toBe(0)
    expect(auroraDown(45)).toBe(0)
  })

  it('brings down whatever still stands as he boards', () => {
    calve(0, 42)
    calve(0, 48, true)
    expect(CALVED).toEqual([42, 48, 48])
    expect(CALVED).toHaveLength(CLIFFS.length)
    expect(auroraDown(52)).toBe(1)
  })

  it('capsizes every floe with the last fall, then brings the aurora down onto the open water (#2727)', () => {
    calve(0, 44)
    for (const f of floes) expect(Math.abs(floePose(f, 47, pose).tiltX)).toBeLessThan(0.1)
    calve(2, 47.5)
    for (const f of floes) {
      // On end while it still shows
      expect(floePose(f, 48.3, pose).tiltX).toBeGreaterThan(1.4)
      expect(pose.y + pose.scale).toBeGreaterThan(SHELF.waterY)
      expect(auroraDown(48.3)).toBe(0)
      floePose(f, 49.2, pose)
      expect(pose.y + pose.scale).toBeLessThan(SHELF.waterY)
    }
    expect(auroraDown(51)).toBe(1)
  })

  it('brings the aurora down at once when the Yeti boards before his second fall (#3407)', () => {
    calve(0, 42.5)
    calve(0, 44.5, true)
    expect(auroraDown(44.5)).toBe(0)
    expect(auroraDown(46)).toBe(1)
  })

  it('drops the last cliff\'s snowmen on the water beside the rails, ahead of the rider', () => {
    for (const { x, z, breakZ } of CLINGERS) {
      expect(ground(x, z)).toBeLessThan(STAND_Y)
      const p = curve.getPointAt((RAILS_S + breakZ) / table.length)
      expect(Math.abs(p.x - RAILS_X)).toBeLessThan(2)
      expect(Math.abs(p.z - breakZ)).toBeLessThan(10)
      expect(z - breakZ).toBeGreaterThan(400)
    }
  })
})

function fromCrackLength(): number {
  let l = 0
  for (let i = 1; i < CRACK_PATH.length; i++) l += Math.hypot(CRACK_PATH[i][0] - CRACK_PATH[i - 1][0], CRACK_PATH[i][1] - CRACK_PATH[i - 1][1])
  return l
}
