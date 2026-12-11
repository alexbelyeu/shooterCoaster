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
import { BLIMP_TOW, towAnchor } from './blimpTow.hot'
import { BLIMP_FLOOR, BLIMP_HOVER, flyHeight, hoverAnchor, hullFloor, pointsFloor, type BlimpPose } from './blimpFlight.hot'

const level = shippedLevel('level1')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const ground = createTerrainSurface(createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('themePark'))
const tow = towOf(level.track.mechanics)!
const profile = rideProfile(table, rideModel(level.track, table), 90)
const eyeUp = EYE_HEIGHT * getTrackDimensions(level.track).trackScale
const { hullX, gondolaY, cells, balloons, balloonScale } = BLIMP_LAYOUT

/** Every vertex of what it draws, as local triplets: the hull, the cells and gondola, and (`withBalloons`) the balloons. */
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

/**
 * GoldenBlimp's frame, from its arrival at the level's boss time over the tow (its balloons popped as the car is grappled),
 * beaten as the tow lets go: the lowest gap under it in flight and while it falls.
 */
function rideTheFinale() {
  const dt = 1 / 60
  const at = level.boss!.at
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
    let target = hoverAnchor(pose, eye.x, eye.y, eye.z, heading.x, heading.z, age, ground)
    const carrying = stage === 'holdOn' || stage === 'carried'
    blend += ((carrying ? 1 : 0) - blend) * (1 - Math.exp(-dt / BLIMP_TOW.blendTau))
    if (blend > 0.001) {
      towAnchor(towAt, eye, heading.x, heading.z, look, carried ? hullX : -150)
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
