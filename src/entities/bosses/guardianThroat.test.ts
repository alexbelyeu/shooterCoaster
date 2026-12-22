import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { GUARDIAN_BODY } from './bossBodies'
import { BOSS_KILL_HOLD_SECONDS } from '@/levels/bossWin'
import { GUARDIAN_DIVE, GUARDIAN_SCALE, GUARDIAN_THROAT_DEFEAT, nextStance, throatFall, throatRecoil } from './guardianMotion.hot'
import { GUARDIAN_MAW, GUARDIAN_THROAT, guardianThroat } from './guardianThroat'
import { roundNumbers } from '@/levels/rideData'
import { JUNGLE_GUARDIAN_THROAT } from '@/levels/environments/biomes/jungle/jungleLevel'

const track = shippedLevel('level8').track
const table = buildArcTable(createTrackCurve(track))
const throat = guardianThroat(table)!
const eye = getTrackDimensions(track).eyeHeight

describe("the Temple Guardian's throat (#1419)", () => {
  it('lies across the end of level 8’s finale straight, its heart short of the brake corner', () => {
    expect(throat).not.toBeNull()
    expect(throat.heartS - throat.mouthS).toBeCloseTo((GUARDIAN_THROAT.mouthZ - GUARDIAN_THROAT.heartZ) * GUARDIAN_SCALE, 3)
    expect(throat.heartS / table.length).toBeGreaterThan(0.85)
    expect(GUARDIAN_BODY.heart[2]).toBe(GUARDIAN_THROAT.heartZ)
  })

  it('is what the boss reads: the ride generator baked this very throat into level 8’s ride data (#2151)', () => {
    expect(JUNGLE_GUARDIAN_THROAT).toEqual(roundNumbers(throat))
  })

  it('keeps every part of it out of the car’s way: the rails run down the middle of its throat, under its roof', () => {
    const root = new THREE.Object3D()
    root.rotation.order = 'YXZ'
    root.rotation.set(throat.pose.pitch, throat.pose.yaw, 0)
    root.position.set(throat.pose.x, throat.pose.y, throat.pose.z)
    root.scale.setScalar(GUARDIAN_SCALE)
    root.updateMatrixWorld()
    const toLocal = root.matrixWorld.clone().invert()
    const p = new THREE.Vector3()
    const { halfWidth, floorY, roofY, railY } = GUARDIAN_THROAT
    const carHalf = getTrackDimensions(track).railGauge / GUARDIAN_SCALE
    let worst = -Infinity
    for (let s = throat.mouthS; s <= throat.heartS - GUARDIAN_DIVE.rearAhead; s += 2) {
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

  it('dives once its eyes break and rears up if the car reaches it unbroken', () => {
    const { mouthS, heartS } = throat
    const { sinkS, riseS, lateAhead, rearAhead } = GUARDIAN_DIVE
    const far = heartS - lateAhead - 1
    expect(nextStance('stand', 5, 1, far, mouthS, heartS)).toBe('stand')
    expect(nextStance('stand', 5, 2, far, mouthS, heartS)).toBe('dive')
    expect(nextStance('stand', 5, 1, heartS - 10, mouthS, heartS)).toBe('stand')
    expect(nextStance('stand', 5, 2, heartS - lateAhead, mouthS, heartS)).toBe('reared')
    expect(nextStance('dive', sinkS + riseS - 0.01, 2, far, mouthS, heartS)).toBe('dive')
    expect(nextStance('dive', sinkS + riseS, 2, far, mouthS, heartS)).toBe('lowered')
    expect(nextStance('lowered', 3, 2, heartS - rearAhead, mouthS, heartS)).toBe('rear')
    expect(nextStance('rear', sinkS + riseS, 2, heartS, mouthS, heartS)).toBe('reared')
    // A dive at the last moment it takes (the car `lateAhead` short of its heart) is lowered before the car, as the ride
    // model runs it, reaches its lips.
    const profile = rideProfile(table, rideModel(track, table), 60)
    const lastDive = profile.findIndex((s) => s >= heartS - lateAhead)
    expect(lastDive).toBeGreaterThan(0)
    expect(profile[lastDive + Math.ceil((sinkS + riseS) * PROFILE_RATE)]).toBeLessThan(mouthS)
    expect(distanceAtT(table, 1)).toBeGreaterThan(heartS)
  })

  it('beaten head down, pulls its head back from round the car before it falls, never burying the rider’s eye (#2004)', () => {
    const NOSE_AND_BROW_FRONT_Z = 244
    const profile = rideProfile(table, rideModel(track, table), 60)
    const root = new THREE.Object3D()
    root.rotation.order = 'YXZ'
    root.scale.setScalar(GUARDIAN_SCALE)
    const toLocal = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const { halfWidth, floorY, roofY, heartZ } = GUARDIAN_THROAT
    const { tilt, sinkDepth } = GUARDIAN_THROAT_DEFEAT
    let kills = 0
    for (let k = 0; k < profile.length && profile[k] < throat.heartS - GUARDIAN_DIVE.rearAhead; k++) {
      if (profile[k] < throat.mouthS - 200) continue
      kills++
      for (let f = 0; f <= BOSS_KILL_HOLD_SECONDS * PROFILE_RATE; f++) {
        const since = f / PROFILE_RATE
        const back = throatRecoil(since)
        const fall = throatFall(since)
        root.rotation.set(throat.pose.pitch - tilt * fall, throat.pose.yaw, 0)
        root.position.set(
          throat.pose.x + throat.along[0] * back,
          throat.pose.y + throat.along[1] * back - sinkDepth * fall,
          throat.pose.z + throat.along[2] * back,
        )
        root.updateMatrixWorld()
        toLocal.copy(root.matrixWorld).invert()
        const s = Math.min(profile[k + f] ?? Infinity, table.length)
        const i = Math.min(table.count - 1, Math.round((s / table.length) * (table.count - 1)))
        p.set(table.x[i], table.y[i] + eye, table.z[i]).applyMatrix4(toLocal)
        const inThroat = fall === 0 && Math.abs(p.x) < halfWidth && p.y > floorY && p.y < roofY && p.z > heartZ
        const inFront = p.z > NOSE_AND_BROW_FRONT_Z
        expect(inThroat || inFront, `killed at arc ${profile[k].toFixed(0)}, ${since.toFixed(2)} s on: eye at ${p.toArray().map((v) => v.toFixed(0))}`).toBe(true)
      }
    }
    expect(kills).toBeGreaterThan(5)
  })
})
