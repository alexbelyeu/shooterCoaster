import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { fovForAspect, BASE_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { EYE_HEIGHT, getTrackDimensions } from '@/track/trackDimensions'
import { towOf } from '@/track/mechanics'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import { BLIMP_CELL_GEO, BLIMP_GONDOLA_GEO, BLIMP_HULL_GEO } from './blimpAssets'
import { BLIMP_LAYOUT } from './bossSpecs'
import { leadHeading } from './bossAim.hot'
import { BLIMP_NIGHT, lampAt, lampHome, lampLights, litTau, litX, towStage } from './blimpMotion.hot'
import { BELLY_DOWN, BLIMP_HANDOFF, BLIMP_HEADING, BLIMP_TOW, flyBeat, towAnchor } from './blimpTow.hot'
import { BLIMP_FLOOR, BLIMP_HOVER, balloonsLeftX, flyHeight, hoverAnchor, hullFloor, lineEndX, towCentre, pointsFloor, type BlimpPose } from './blimpFlight.hot'

const level = shippedLevel('level1')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const ground = createTerrainSurface(createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('themePark'))
const tow = towOf(level.track.mechanics) ?? missing('a tow')
const at = level.boss?.at ?? missing('a boss')
const profile = rideProfile(table, rideModel(level.track, table), 90)
const eyeUp = EYE_HEIGHT * getTrackDimensions(level.track).trackScale
const { hullX, gondolaY, cells, balloons, balloonScale } = BLIMP_LAYOUT
const BALLOONS_UP = balloons.map(() => 1)

function missing(what: string): never {
  throw new Error(`level 1 has ${what}`)
}

/** Every vertex it draws, as local triplets. */
function drawnPoints(withBalloons: boolean): number[] {
  const out: number[] = []
  const add = (geo: THREE.BufferGeometry, ox: number, oy: number, scale = 1, bob = 0) => {
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) out.push(ox + p.getX(i) * scale, oy + p.getY(i) * scale - bob, p.getZ(i) * scale)
  }
  add(BLIMP_HULL_GEO, 0, 0)
  for (const [x, y] of cells) add(BLIMP_CELL_GEO, x, y)
  add(BLIMP_GONDOLA_GEO, hullX, gondolaY)
  if (withBalloons) for (const [x, y] of balloons) add(BALLOON_GEO, x, y, balloonScale, 6)
  return out
}
const DRAWN = { aloft: drawnPoints(true), carried: drawnPoints(false) }

/** Spots over its hull as the rider sees it, local [x, y]. */
const HULL_SPOTS = [-160, -80, 0, 80, 160].flatMap((dx) => [-40, 0, 40].map((y) => [hullX + dx, y]))

/** The gap under its lowest drawn point, origin at `y`. */
const gapUnder = (p: BlimpPose, y: number) => y - pointsFloor(p.hp.length ? DRAWN.aloft : DRAWN.carried, ground, p, 0)

/** GoldenBlimp's frames from its arrival through the tow (balloons popped as it grapples), beaten as the tow lets go. */
function rideTheFinale() {
  const dt = 1 / 60
  const pose: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, lean: 0, roll: 0, squash: 1, hp: BALLOONS_UP }
  const heading = { x: 0, z: 0, rate: 0, lastX: 0, lastZ: 0 }
  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const towAt = new THREE.Vector3()
  let y = 0
  let blend = 0
  let fallSpeed = 0
  let flying = Infinity
  let falling = Infinity
  let landed = false
  let carried = false
  for (let age = 0; age < 60 && !landed; age += dt) {
    const d = riddenAt(profile, at + age)
    const t = tAtDistance(table, d)
    eye.copy(curve.getPointAt(t))
    eye.y += eyeUp
    look.copy(curve.getTangentAt(t))
    const share = d / table.length
    const stage = towStage(share, tow.from, tow.to, BLIMP_TOW.holdOn / table.length)
    carried ||= stage === 'carried'
    pose.hp = carried ? [] : BALLOONS_UP
    const flatLength = Math.hypot(look.x, look.z)
    leadHeading(heading, look.x / flatLength, look.z / flatLength, dt, age === 0, { rateTau: 0.6, headingTau: 0.4, lead: 0.4 })

    const lastX = pose.x
    const lastZ = pose.z
    let target = hoverAnchor(pose, eye.x, eye.y, eye.z, heading.x, heading.z, age, ground, carried ? 0 : balloonsLeftX(BALLOONS_UP))
    const carrying = stage === 'holdOn' || stage === 'carried'
    blend += ((carrying ? 1 : 0) - blend) * (1 - Math.exp(-dt / BLIMP_TOW.blendTau))
    if (blend > 0.001) {
      const centre = carried ? hullX : -150
      towAnchor(towAt, eye, heading.x, heading.z, look, centre)
      if (carried) {
        // Its beats (#2359) turn and move it over the rides.
        const turn = flyBeat(towAt, (share - tow.from) / (tow.to - tow.from), 1, heading.x, heading.z, centre, 0, 0)
        pose.rx = pose.rx * Math.cos(turn) + heading.x * Math.sin(turn)
        pose.rz = pose.rz * Math.cos(turn) + heading.z * Math.sin(turn)
      }
      pose.x += (towAt.x - pose.x) * blend
      pose.z += (towAt.z - pose.z) * blend
      target += (towAt.y - target) * blend
    }
    const k = 1 - Math.exp(-dt / (carrying ? BLIMP_TOW.blendTau : BLIMP_HOVER.followTau))
    if (stage !== 'after') {
      y = age === 0 ? target : flyHeight(y, target, k, ground, pose, (pose.x - lastX) / dt, (pose.z - lastZ) / dt)
      flying = Math.min(flying, gapUnder(pose, y))
    } else {
      pose.roll = -0.5
      fallSpeed += 90 * dt
      const floor = hullFloor(ground, pose, 0)
      y = Math.max(floor, y - fallSpeed * dt)
      landed = y <= floor
      falling = Math.min(falling, gapUnder(pose, y))
    }
  }
  return { carried, landed, flying, falling }
}

describe('the Golden Blimp never dips into the ground (#1737)', () => {
  const finale = rideTheFinale()

  it('rides level 1 from its arrival through the tow, and falls until it lands', () => {
    expect(finale.carried).toBe(true)
    expect(finale.landed).toBe(true)
  })

  it('keeps every drawn point of it clear of the terrain through the weave and the tow', () => {
    expect(finale.flying).toBeGreaterThan(BLIMP_FLOOR.clearance * 0.75)
  })

  it('falls onto the ground, not through it', () => {
    expect(finale.falling).toBeGreaterThan(-BLIMP_FLOOR.clearance * 0.25)
  })

  it('climbs for a rise ahead before it is over it', () => {
    const slope = (x: number) => Math.max(0, x) * 0.5
    const p: BlimpPose = { x: -400, z: 0, rx: 1, rz: 0, lean: 0, roll: 0, squash: 1, hp: [] }
    const y = flyHeight(-1000, -1000, 0.1, slope, p, 500, 0)
    expect(y).toBeGreaterThan(hullFloor(slope, p, BLIMP_FLOOR.clearance) + 100)
  })
})

/**
 * The last 8 s of an unbeaten blimp, `hp` left on it, in a view of `aspect`; by `night` only the balloons its lamp lights are
 * open. The `longest` stretch (s) with no open part in the view, the share of it with one `clear` under the boss bar, whose foot
 * is at `bar` (NDC), the share of its hull `below` that at 54 and 56 s with its gondola, and the least `gap` under it.
 * `beatenAt`: it is beaten then, flops where it is and deflates; `fallen` is the mean share of its hull below the bar over the 1.5 s after.
 */
function rideTheEnding(hp: readonly number[], aspect: number, night = false, bar = 1, beatenAt = Infinity) {
  const dt = 1 / 30
  const pose: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, lean: 0, roll: 0, squash: 1, hp }
  const heading = { x: 0, z: 0, rate: 0, lastX: 0, lastZ: 0 }
  const camera = new THREE.PerspectiveCamera(fovForAspect(BASE_VERTICAL_FOV, aspect), aspect, 1, 5000)
  const look = new THREE.Vector3()
  const place = new THREE.Vector3()
  const part = new THREE.Vector3()
  const towing = hp.slice(0, balloons.length).some((h) => h > 0)
  const cellsLeft = cells.filter((_, i) => hp[balloons.length + i] > 0)
  const balloonsUp = balloons.map((_, i) => i).filter((i) => hp[i] > 0)
  const open = towing ? balloons.filter((_, i) => hp[i] > 0) : cellsLeft.length > 0 ? cellsLeft : [[hullX, gondolaY]]
  const k = 1 - Math.exp(-dt / BLIMP_TOW.blendTau)
  let y = 0
  let centre = 0
  let gap = 0
  let longest = 0
  let steps = 0
  let clear = 0
  let least = Infinity
  const below: number[] = []
  const fallen: number[] = []
  let lamp = 0
  let low = 0
  for (let s = RUN_SECONDS - 9; s < RUN_SECONDS; s += dt) {
    const first = y === 0
    const d = riddenAt(profile, s)
    const t = tAtDistance(table, d)
    const share = d / table.length
    look.copy(curve.getTangentAt(t))
    camera.position.copy(curve.getPointAt(t)).y += eyeUp
    camera.lookAt(part.copy(camera.position).add(look))
    camera.updateMatrixWorld()
    const flat = Math.hypot(look.x, look.z)
    leadHeading(heading, look.x / flat, look.z / flat, dt, first, BLIMP_HEADING)
    const settling = share > tow.to - BLIMP_HANDOFF.lowers / table.length
    const towShare = (share - tow.from) / (tow.to - tow.from)
    lamp = towShare > BLIMP_NIGHT.homeFrom ? lampHome(lamp, dt, balloons.length) : lampAt(s - at, balloons.length)
    const wanted = towCentre(!towing ? null : night && aspect < 1 && !settling ? litX(lamp, hp, balloons) : aspect < 1 || settling ? lineEndX(hp, settling) : balloonsLeftX(hp), aspect < 1, settling)
    const tau = night && aspect < 1 && towing ? litTau(centre, wanted, BLIMP_TOW.blendTau) : BLIMP_TOW.blendTau
    centre = first ? wanted : centre + (wanted - centre) * (1 - Math.exp(-dt / tau))
    towAnchor(place, camera.position, heading.x, heading.z, look, centre)
    low += ((settling ? 1 : 0) - low) * k
    const down = s >= beatenAt
    if (down) pose.squash = Math.max(0.3, 1 - (0.7 * (s - beatenAt)) / 0.8)
    pose.lean = down ? pose.lean * (1 - k) : BELLY_DOWN.lean * low
    const turn = flyBeat(place, towShare, 1, heading.x, heading.z, centre, low, towing ? 0 : BELLY_DOWN.turn * low)
    const yaw = Math.atan2(-heading.x, -heading.z) + turn
    pose.rx = Math.cos(yaw)
    pose.rz = -Math.sin(yaw)
    if (down) place.set(pose.x, place.y, pose.z)
    const vx = first ? 0 : (place.x - pose.x) / dt
    const vz = first ? 0 : (place.z - pose.z) / dt
    pose.x = place.x
    pose.z = place.z
    if (down) y = hullFloor(ground, pose, 0)
    else y = flyHeight(first ? place.y : y, place.y, k, ground, pose, vx, vz, settling ? BLIMP_HANDOFF.clearance : undefined)
    if (s < RUN_SECONDS - 8) continue
    const project = (px: number, py: number) => {
      const toRider = py * Math.sin(pose.lean)
      part.set(pose.x + pose.rx * px - pose.rz * toRider, y + py * Math.cos(pose.lean) * pose.squash, pose.z + pose.rz * px + pose.rx * toRider).project(camera)
      return Math.abs(part.x) < 1 && Math.abs(part.y) < 1 && part.z < 1
    }
    const up = open.filter((_, i) => !(night && towing) || lampLights(balloonsUp[i], lamp, hp, balloons.length))
    const seen = up.some(([px, py]) => project(px, py))
    steps++
    if (up.some(([px, py]) => project(px, py) && part.y < bar)) clear++
    if (!towing) least = Math.min(least, y - pointsFloor(DRAWN.carried, ground, pose, 0))
    if (down && s < beatenAt + 1.5) fallen.push(HULL_SPOTS.filter(([px, py]) => project(px, py) && part.y < bar).length / HULL_SPOTS.length)
    if ([54, 56].some((at) => Math.abs(s - at) < dt / 2)) {
      const hull = HULL_SPOTS.filter(([px, py]) => (project(px, py), part.y < bar)).length / HULL_SPOTS.length
      project(hullX, gondolaY)
      below.push(part.y < bar ? hull : 0)
    }
    gap = seen ? 0 : gap + dt
    longest = Math.max(longest, gap)
  }
  return { longest, clear: clear / steps, below, least, fallen: fallen.reduce((sum, f) => sum + f, 0) / fallen.length }
}

describe('an unbeaten Golden Blimp leads the car home (#3024)', () => {
  /** The phones it is ridden on, and where the boss bar's foot is in each (`HUD.css` `.hud-boss`). */
  const phones = [['Safari', 390, 664, 158], ['the installed app', 390, 844, 158], ['a phone held sideways', 844, 390, 65]] as const
  for (const [phone, width, height, foot] of phones) {
    it.each([['its gas cells', [0, 0, 0, 0, 0, 8, 5, 3]], ['its last cell', [0, 0, 0, 0, 0, 0, 5, 3]]])(`keeps %s under the boss bar in ${phone} (#3329)`, (_, hp) => {
      const ending = rideTheEnding(hp, width / height, false, 1 - (2 * foot) / height)
      // Its cells alone, all the way to the last second: a ride also has its open hatch to shoot.
      expect(ending.clear).toBeGreaterThan(0.75)
      expect(ending.below).toHaveLength(2)
      // Along the bare track: the ride's own camera (`cameraRig.hot.ts`) shows over half of it there; on his tow place it was none.
      for (const share of ending.below) expect(share).toBeGreaterThan(0.3)
      // Leaning its belly out, it still clears the lawn.
      expect(ending.least).toBeGreaterThan(0)
    })

    // A hit a second beats it at 57 s of a run, whose slow-mo has the car ~0.8 s behind this full-speed ride.
    it(`flops under the boss bar in ${phone} when a slow player beats it (#3358)`, () => {
      expect(rideTheEnding([0, 0, 0, 0, 0, 0, 1, 0], width / height, false, 1 - (2 * foot) / height, 56.1).fallen).toBeGreaterThan(0.25)
    })
  }

  const left: [string, number[]][] = [
    ['all five balloons', [3, 3, 3, 3, 3, 7, 7, 6]],
    ['the outer balloons', [3, 0, 0, 3, 3, 7, 7, 6]],
    ['the far balloon', [0, 0, 0, 0, 3, 7, 7, 6]],
    ['the near balloon', [3, 0, 0, 0, 0, 7, 7, 6]],
    ['its gas cells', [0, 0, 0, 0, 0, 7, 7, 6]],
    ['its left cell', [0, 0, 0, 0, 0, 7, 0, 6]],
    ['its right cell', [0, 0, 0, 0, 0, 0, 7, 6]],
    ['its right cell alone', [0, 0, 0, 0, 0, 0, 7, 0]],
    ['its gondola', [0, 0, 0, 0, 0, 0, 0, 6]],
  ]
  for (const [view, aspect] of [['an upright phone', 390 / 844], ['an upright tablet', 820 / 1180], ['a desktop', 16 / 9]] as const) {
    it.each(left)(`keeps %s in the view of ${view} for the last 8 s`, (_, hp) => {
      expect(rideTheEnding(hp, aspect).longest).toBeLessThan(1)
    })

    it.each(left.slice(0, 4))(`keeps the one its lamp lights of %s in the view of ${view} for the last 8 s by night (#3039)`, (_, hp) => {
      expect(rideTheEnding(hp, aspect, true).longest).toBeLessThan(1)
    })
  }

  it('is centred by a narrow view on the far end of its line, whichever balloons are popped', () => {
    expect(lineEndX([3, 0, 0, 3, 3], false)).toBe(lineEndX(BALLOONS_UP, false))
    expect(lineEndX([3, 0, 0, 0, 0], false)).toBeGreaterThan(lineEndX([3, 0, 3, 0, 0], false))
    expect(lineEndX([0, 0, 0, 0, 0, 7, 7, 6], false)).toBe(0)
  })
})

describe('the Golden Blimp crosses the view with the balloons still up (#2175)', () => {
  it("centres the middle of those left, the hull's tail once none are", () => {
    expect(balloonsLeftX(BALLOONS_UP)).toBeCloseTo(balloons.reduce((sum, [x]) => sum + x, 0) / balloons.length)
    expect(balloonsLeftX([0, 0, 0, 3, 1, 7, 7, 6])).toBeCloseTo((balloons[3][0] + balloons[4][0]) / 2)
    expect(balloonsLeftX([0, 0, 0, 0, 0, 7, 7, 6])).toBe(0)
  })

  it('puts that local x on the crossing', () => {
    const p: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, lean: 0, roll: 0, squash: 1, hp: BALLOONS_UP }
    hoverAnchor(p, 0, 0, 0, 0, -1, 0, () => 0)
    const tail = p.x
    hoverAnchor(p, 0, 0, 0, 0, -1, 0, () => 0, balloons[4][0])
    expect(p.x + p.rx * balloons[4][0]).toBeCloseTo(tail)
  })
})
