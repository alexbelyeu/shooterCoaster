import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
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
import { leadHeading } from './bossCycle.hot'
import { towStage } from './blimpMotion.hot'
import { BLIMP_TOW, flyBeat, towAnchor } from './blimpTow.hot'
import { BLIMP_FLOOR, BLIMP_HOVER, balloonsLeftX, flyHeight, hoverAnchor, hullFloor, pointsFloor, type BlimpPose } from './blimpFlight.hot'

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

/** The gap under its lowest drawn point, origin at `y`. */
const gapUnder = (p: BlimpPose, y: number) => y - pointsFloor(p.balloons ? DRAWN.aloft : DRAWN.carried, ground, p, 0)

/** GoldenBlimp's frames from its arrival through the tow (balloons popped as it grapples), beaten as the tow lets go. */
function rideTheFinale() {
  const dt = 1 / 60
  const pose: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, pitch: 0, roll: 0, squash: 1, balloons: true }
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
    pose.balloons = !carried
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
        const turn = flyBeat(towAt, (share - tow.from) / (tow.to - tow.from), 1, heading.x, heading.z, centre)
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
    const p: BlimpPose = { x: -400, z: 0, rx: 1, rz: 0, pitch: 0, roll: 0, squash: 1, balloons: false }
    const y = flyHeight(-1000, -1000, 0.1, slope, p, 500, 0)
    expect(y).toBeGreaterThan(hullFloor(slope, p, BLIMP_FLOOR.clearance) + 100)
  })
})

describe('the Golden Blimp crosses the view with the balloons still up (#2175)', () => {
  it("centres the middle of those left, the hull's tail once none are", () => {
    expect(balloonsLeftX(BALLOONS_UP)).toBeCloseTo(balloons.reduce((sum, [x]) => sum + x, 0) / balloons.length)
    expect(balloonsLeftX([0, 0, 0, 3, 1, 7, 7, 6])).toBeCloseTo((balloons[3][0] + balloons[4][0]) / 2)
    expect(balloonsLeftX([0, 0, 0, 0, 0, 7, 7, 6])).toBe(0)
  })

  it('puts that local x on the crossing', () => {
    const p: BlimpPose = { x: 0, z: 0, rx: 1, rz: 0, pitch: 0, roll: 0, squash: 1, balloons: true }
    hoverAnchor(p, 0, 0, 0, 0, -1, 0, () => 0)
    const tail = p.x
    hoverAnchor(p, 0, 0, 0, 0, -1, 0, () => 0, balloons[4][0])
    expect(p.x + p.rx * balloons[4][0]).toBeCloseTo(tail)
  })
})
