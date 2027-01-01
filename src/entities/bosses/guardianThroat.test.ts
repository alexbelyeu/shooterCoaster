import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { distanceAtT, tAtDistance } from '@/track/arcLength.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE, riddenAt } from '@/track/ridePhysics.hot'
import { BASE_VERTICAL_FOV, MAX_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { GUARDIAN_BODY } from './bossBodies'
import { BOSS_KILL_HOLD_SECONDS } from '@/levels/bossWin'
import { GUARDIAN_DIVE, GUARDIAN_HEAD_AT, GUARDIAN_SCALE, GUARDIAN_STANCES, GUARDIAN_THROAT_DEFEAT, nextStance, throatFall, throatRecoil } from './guardianMotion.hot'
import { GUARDIAN_MAW, GUARDIAN_THROAT, guardianThroat } from './guardianThroat'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { roundNumbers } from '@/levels/rideData'
import { JUNGLE_GUARDIAN_THROAT } from '@/levels/environments/biomes/jungle/jungleLevel'

const track = shippedLevel('level8').track
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const throat = guardianThroat(table)!
const eye = getTrackDimensions(track).eyeHeight
/** How far the ride review runs behind the ride profile. */
const RIDE_REVIEW_LAG_S = 0.9
/** The face's furthest reach towards the car, its nose and brow, in its model frame. */
const NOSE_AND_BROW_FRONT_Z = 244
/** Its bar's lower edge on an 844x390 screen (68 px down), in the camera's -1 to 1. */
const BAR_BOTTOM_NDC = 1 - (2 * 68) / 390
/** An eye socket's reach over its middle, in its model frame. */
const EYE_SOCKET_HALF = 55
/** When a rider at one hit a second breaks his heart in the ride review. */
const BEGINNER_KILL_S = 58

/** Stands `root` as its head lies across the rails, pulled `back` along them and `fall` (0 to 1) of its way down. */
function layHead(root: THREE.Object3D, back: number, fall = 0) {
  const { pose, along } = throat
  const { tilt, sinkDepth } = GUARDIAN_THROAT_DEFEAT
  root.rotation.set(pose.pitch - tilt * fall, pose.yaw, 0, 'YXZ')
  root.position.set(pose.x + along[0] * back, pose.y + along[1] * back - sinkDepth * fall, pose.z + along[2] * back)
  root.scale.setScalar(GUARDIAN_SCALE)
  root.updateMatrixWorld()
}

/** Lays `root` as it lies `since` s after pulling its head back: back there, then heaved nearer (`surge`). */
function layRecoiled(root: THREE.Object3D, since: number, wide: boolean) {
  const { back, close } = GUARDIAN_HEAD_AT
  const k = throatRecoil(Math.max(0, since - GUARDIAN_STANCES.recoiled.afterS!)) / GUARDIAN_THROAT_DEFEAT.recoil
  layHead(root, since < GUARDIAN_THROAT_DEFEAT.recoilS ? throatRecoil(since) : back.back + (close.back - back.back) * k)
  root.position.y += close.up * k
  if (wide) root.position.z += close.side * k
  root.updateMatrixWorld()
}

/** When it looms over a slow rider at the latest (level time): every stance on its banks run out, then the lunge. */
function loomedAt(): number {
  let at = shippedLevel('level8').boss!.at + GUARDIAN_DIVE.lungeS
  for (const stance of ['first', 'wade', 'second', 'return', 'near'] as const) at += GUARDIAN_STANCES[stance].afterS!
  return at
}

/** Whether `p`, the rider's eye in its model frame, is inside its throat or out in front of its face: never in its stone. */
function eyeClear(p: THREE.Vector3): boolean {
  const { halfWidth, floorY, roofY, heartZ } = GUARDIAN_THROAT
  return p.z > NOSE_AND_BROW_FRONT_Z || (Math.abs(p.x) < halfWidth && p.y > floorY && p.y < roofY && p.z > heartZ)
}

describe("the Temple Guardian's throat (#1419)", () => {
  it('lies across the end of level 8’s finale straight, its heart short of the brake corner', () => {
    expect(throat).not.toBeNull()
    expect(throat.heartS - throat.mouthS).toBeCloseTo((GUARDIAN_THROAT.mouthZ - GUARDIAN_THROAT.heartZ) * GUARDIAN_SCALE, 3)
    expect(throat.heartS / table.length).toBeGreaterThan(0.85)
    expect(GUARDIAN_BODY.heart[2]).toBe(GUARDIAN_THROAT.heartZ)
  })

  it('is what the boss reads: the ride generator baked this very throat into level 8’s ride data (#2151)', () => {
    expect(JUNGLE_GUARDIAN_THROAT).toEqual(roundNumbers(throat, 4))
  })

  it('keeps every part of it out of the car’s way: the rails run down the middle of its throat, under its roof', () => {
    const root = new THREE.Object3D()
    layHead(root, 0)
    const toLocal = root.matrixWorld.clone().invert()
    const p = new THREE.Vector3()
    const { halfWidth, floorY, roofY, railY } = GUARDIAN_THROAT
    const carHalf = getTrackDimensions(track).railGauge / GUARDIAN_SCALE
    let worst = -Infinity
    for (let s = throat.mouthS; s <= throat.heartS - GUARDIAN_DIVE.recoilAhead; s += 2) {
      const i = Math.min(table.count - 1, Math.max(0, Math.round((s / table.length) * (table.count - 1))))
      p.set(table.x[i], table.y[i], table.z[i]).applyMatrix4(toLocal)
      worst = Math.max(worst, Math.abs(p.x) + carHalf - halfWidth, Math.abs(p.y - railY) - 2, floorY - p.y, p.y + eye / GUARDIAN_SCALE + 4 - roofY)
    }
    expect(worst).toBeLessThan(0)
  })

  it('opens its mouth round the throat: the lips, bead and all, clear of the car riding in (#2130)', () => {
    const { rx, ry, cy, bead } = GUARDIAN_MAW
    const { halfWidth, floorY, roofY } = GUARDIAN_THROAT
    expect(cy + ry - bead).toBeGreaterThanOrEqual(roofY)
    expect(cy - ry + bead).toBeLessThanOrEqual(floorY)
    expect(rx).toBeGreaterThan(halfWidth)
  })

  it('dives once its eyes break and pulls back if the car reaches its heart unbroken', () => {
    const { mouthS, heartS } = throat
    const { lungeS, lateAhead, recoilAhead } = GUARDIAN_DIVE
    const far = heartS - lateAhead - 1
    expect(nextStance('near', 1, 3, far, heartS)).toBe('near')
    expect(nextStance('near', 1, 4, far, heartS)).toBe('dive')
    expect(nextStance('dive', lungeS - 0.01, 4, far, heartS)).toBe('dive')
    expect(nextStance('dive', lungeS, 4, far, heartS)).toBe('lowered')
    expect(nextStance('lowered', 3, 4, heartS - recoilAhead, heartS)).toBe('recoiled')
    const { afterS } = GUARDIAN_STANCES.recoiled
    expect(nextStance('recoiled', afterS! - 0.01, 4, heartS + 100, heartS)).toBe('recoiled')
    expect(nextStance('recoiled', afterS!, 4, heartS + 100, heartS)).toBe('surge')
    expect(nextStance('recoiled', 10, 3, heartS + 100, heartS)).toBe('recoiled')
    expect(nextStance('surge', 10, 4, heartS + 100, heartS)).toBe('surge')
    // A dive at the last moment it takes (the car `lateAhead` short of its heart) is lowered before the car, as the ride
    // model runs it, reaches its lips.
    const profile = rideProfile(table, rideModel(track, table), 60)
    const lastDive = profile.findIndex((s) => s >= heartS - lateAhead)
    expect(lastDive).toBeGreaterThan(0)
    expect(profile[lastDive + Math.ceil(lungeS * PROFILE_RATE)]).toBeLessThan(mouthS)
    expect(distanceAtT(table, 1)).toBeGreaterThan(heartS)
  })

  it('beaten head down, pulls its head back from round the car before it falls, never burying the rider’s eye (#2004)', () => {
    const profile = rideProfile(table, rideModel(track, table), 60)
    const root = new THREE.Object3D()
    const toLocal = new THREE.Matrix4()
    const p = new THREE.Vector3()
    let kills = 0
    for (let k = 0; k < profile.length && profile[k] < throat.heartS - GUARDIAN_DIVE.recoilAhead; k++) {
      if (profile[k] < throat.mouthS - 200) continue
      kills++
      for (let f = 0; f <= BOSS_KILL_HOLD_SECONDS * PROFILE_RATE; f++) {
        const since = f / PROFILE_RATE
        const fall = throatFall(since)
        layHead(root, throatRecoil(since), fall)
        toLocal.copy(root.matrixWorld).invert()
        const s = Math.min(profile[k + f] ?? Infinity, table.length)
        const i = Math.min(table.count - 1, Math.round((s / table.length) * (table.count - 1)))
        p.set(table.x[i], table.y[i] + eye, table.z[i]).applyMatrix4(toLocal)
        expect(eyeClear(p) && (fall === 0 || p.z > NOSE_AND_BROW_FRONT_Z), `killed at arc ${profile[k].toFixed(0)}, ${since.toFixed(2)} s on: eye at ${p.toArray().map((v) => v.toFixed(0))}`).toBe(true)
      }
    }
    expect(kills).toBeGreaterThan(5)
  })

  it.each([['an upright phone', 390 / 844], ['a desktop', 16 / 9]] as const)("missed, it keeps its heart in the frame of %s to the run's end, its head clear of the car (#3072)", (_, aspect) => {
    const profile = rideProfile(table, rideModel(track, table), 90)
    const camera = new THREE.PerspectiveCamera(aspect < 1 ? MAX_VERTICAL_FOV : BASE_VERTICAL_FOV, aspect, 1, 5000)
    const root = new THREE.Object3D()
    const p = new THREE.Vector3()
    for (const lag of [0, RIDE_REVIEW_LAG_S]) {
      const arcAt = (s: number) => riddenAt(profile, s - lag)
      let missed = 50
      while (arcAt(missed) < throat.heartS - GUARDIAN_DIVE.recoilAhead) missed += 1 / 60
      expect(missed).toBeLessThan(RUN_SECONDS - 1)
      for (let s = missed; s < RUN_SECONDS; s += 1 / 60) {
        const t = tAtDistance(table, arcAt(s))
        camera.position.copy(curve.getPointAt(t)).y += eye
        camera.lookAt(p.copy(camera.position).add(curve.getTangentAt(t)))
        camera.updateMatrixWorld()
        layRecoiled(root, s - missed, aspect > 1)
        expect(eyeClear(root.worldToLocal(p.copy(camera.position))), `${s.toFixed(2)} s, eye at ${p.toArray().map((v) => v.toFixed(0))}`).toBe(true)
        p.fromArray(GUARDIAN_BODY.heart).applyMatrix4(root.matrixWorld).project(camera)
        expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${s.toFixed(2)} s, ${lag} s behind`).toBeLessThan(0.6)
        expect(p.z).toBeLessThan(1)
      }
    }
  })

  it.each([['an upright phone', 390 / 844], ['a desktop', 16 / 9]] as const)("a slow rider's, its eyes unbroken: they and its heart stay in the frame of %s to the run's last fifth of a second, its head clear of the car (#3096)", (_, aspect) => {
    const profile = rideProfile(table, rideModel(track, table), 90)
    const camera = new THREE.PerspectiveCamera(aspect < 1 ? MAX_VERTICAL_FOV : BASE_VERTICAL_FOV, aspect, 1, 5000)
    const root = new THREE.Object3D()
    const p = new THREE.Vector3()
    const { eye: [x, y, z], heart } = GUARDIAN_BODY
    const lowered = loomedAt()
    const crash = lowered + GUARDIAN_STANCES.loomed.afterS!
    expect(crash + GUARDIAN_THROAT_DEFEAT.recoilS).toBeLessThan(RUN_SECONDS - 2)
    const { back, up, side } = GUARDIAN_HEAD_AT.over
    for (const lag of [0, RIDE_REVIEW_LAG_S]) {
      for (let s = lowered; s < RUN_SECONDS - 0.2; s += 1 / 60) {
        const t = tAtDistance(table, riddenAt(profile, s - lag))
        camera.position.copy(curve.getPointAt(t)).y += eye
        camera.lookAt(p.copy(camera.position).add(curve.getTangentAt(t)))
        camera.updateMatrixWorld()
        layHead(root, back)
        const loom = 1 - throatRecoil(Math.max(0, s - crash)) / GUARDIAN_THROAT_DEFEAT.recoil
        root.position.y += up * loom
        if (aspect > 1) root.position.z += side * loom
        root.updateMatrixWorld()
        expect(eyeClear(root.worldToLocal(p.copy(camera.position))), `${s.toFixed(2)} s`).toBe(true)
        for (const part of [[x, y, z], [-x, y, z], heart] as const) {
          p.fromArray(part).applyMatrix4(root.matrixWorld).project(camera)
          expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${part}, ${s.toFixed(2)} s, ${lag} s behind`).toBeLessThan(1)
          expect(p.z).toBeLessThan(1)
        }
      }
    }
  })

  it("a slow rider's, its eyes just broken: nearer, its eyes stay under its bar on a phone held sideways (#3333)", () => {
    const profile = rideProfile(table, rideModel(track, table), 90)
    const camera = new THREE.PerspectiveCamera(BASE_VERTICAL_FOV, 844 / 390, 1, 5000)
    const root = new THREE.Object3D()
    const p = new THREE.Vector3()
    const { eye: [x, y, z] } = GUARDIAN_BODY
    const crash = loomedAt()
    for (let s = crash + GUARDIAN_THROAT_DEFEAT.recoilS; s < BEGINNER_KILL_S; s += 1 / 60) {
      const t = tAtDistance(table, riddenAt(profile, s - RIDE_REVIEW_LAG_S))
      camera.position.copy(curve.getPointAt(t)).y += eye
      camera.lookAt(p.copy(camera.position).add(curve.getTangentAt(t)))
      camera.updateMatrixWorld()
      layRecoiled(root, s - crash, true)
      for (const across of [x, -x]) {
        p.set(across, y + EYE_SOCKET_HALF, z).applyMatrix4(root.matrixWorld).project(camera)
        expect(p.y, `${s.toFixed(2)} s`).toBeLessThan(BAR_BOTTOM_NDC)
      }
    }
  })

  it.each([['an upright phone', 390 / 844], ['a desktop', 16 / 9]] as const)("a slow rider's, its chest unbroken: each glyph stays above the ground, and in the frame of %s until the car turns for home (#3114)", (_, aspect) => {
    const profile = rideProfile(table, rideModel(track, table), 90)
    const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
    const camera = new THREE.PerspectiveCamera(aspect < 1 ? MAX_VERTICAL_FOV : BASE_VERTICAL_FOV, aspect, 1, 5000)
    const root = new THREE.Object3D()
    const p = new THREE.Vector3()
    const { chestGlyph: [x, y, z] } = GUARDIAN_BODY
    const { back, up, side } = GUARDIAN_HEAD_AT.over
    layHead(root, back)
    root.position.y += up
    if (aspect > 1) root.position.z += side
    root.updateMatrixWorld()
    for (const [lag, turningHomeS] of [[0, 1.1], [RIDE_REVIEW_LAG_S, 0.2]]) {
      for (let s = loomedAt(); s < RUN_SECONDS - turningHomeS; s += 1 / 60) {
        const t = tAtDistance(table, riddenAt(profile, s - lag))
        camera.position.copy(curve.getPointAt(t)).y += eye
        camera.lookAt(p.copy(camera.position).add(curve.getTangentAt(t)))
        camera.updateMatrixWorld()
        expect(eyeClear(root.worldToLocal(p.copy(camera.position))), `${s.toFixed(2)} s`).toBe(true)
        for (const across of [x, -x]) {
          p.set(across, y, z).applyMatrix4(root.matrixWorld)
          expect(p.y, 'over the ground').toBeGreaterThan(groundFn(p.x, p.z))
          p.project(camera)
          expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${across}, ${s.toFixed(2)} s, ${lag} s behind`).toBeLessThan(1)
          expect(p.z).toBeLessThan(1)
        }
      }
    }
  })
})
