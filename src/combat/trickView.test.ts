import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { advanceGameTime, resetGameTime } from '@/core/gameClock'
import { trickKill, watchTrickView } from './trickView.hot'

const camera = new THREE.PerspectiveCamera(75, 16 / 9, 1, 5000)
const f = camera.projectionMatrix.elements

/** A point at NDC (x, y), `depth` ahead of a camera at the origin looking down -z. */
const at = (x: number, y: number, depth: number) => new THREE.Vector3((x * depth) / f[0], (y * depth) / f[5], -depth)

/** A kill at a place, by the view alone. */
function trickView(place: THREE.Vector3) {
  const body = new THREE.Object3D()
  body.position.copy(place)
  return trickKill('shark', body)
}

/** A second of ride: each frame the camera turns by `yaw` and runs `ahead`. */
function ride(yaw: number, ahead: number) {
  for (let i = 0; i < 60; i++) {
    camera.rotateY(yaw / 60)
    camera.translateZ(-ahead / 60)
    camera.updateMatrixWorld()
    advanceGameTime(1 / 60)
    watchTrickView(camera)
  }
}

beforeEach(() => {
  resetGameTime()
  camera.position.set(0, 0, 0)
  camera.quaternion.identity()
  camera.updateMatrixWorld()
  watchTrickView(camera)
})
afterEach(resetGameTime)

describe('trickView', () => {
  it('reads how far off a target stands', () => {
    const v = trickView(at(-0.5, 0.8, 400))
    expect(v.depth).toBeCloseTo(400)
  })

  it('has nothing on its way out of a view that stands still', () => {
    ride(0, 0)
    expect(trickView(at(0.9, 0, 400)).leavesIn).toBe(Infinity)
  })

  it('times the way out as the ride runs past a target', () => {
    ride(0, 100)
    // 400 ahead of where the camera is now, at 0.9 of the way out: it leaves once 40 of them are gone, 0.4 s.
    const p = at(0.9, 0, 400).add(camera.position)
    expect(trickView(p).leavesIn).toBeGreaterThan(0.35)
    expect(trickView(p).leavesIn).toBeLessThan(0.55)
  })

  it('knows the side a turn leaves behind from the one it brings in', () => {
    ride(0.5, 0)
    const spot = (x: number) => at(x, 0, 400).applyQuaternion(camera.quaternion)
    expect(trickView(spot(0.9)).leavesIn).toBeLessThan(0.5)
    expect(trickView(spot(-0.9)).leavesIn).toBe(Infinity)
  })

  it("keeps nothing of the last run's view when the clock starts over", () => {
    ride(0.5, 0)
    resetGameTime()
    watchTrickView(camera)
    camera.rotateY(1)
    camera.updateMatrixWorld()
    expect(trickView(at(0.9, 0, 400).applyQuaternion(camera.quaternion)).leavesIn).toBe(Infinity)
  })

  it('knows a ride that runs backwards from one that runs forwards or stands', () => {
    ride(0, 0)
    expect(trickView(at(0, 0, 400)).backing).toBeCloseTo(0)
    ride(0, 80)
    expect(trickView(at(0, 0, 400)).backing).toBeLessThan(-10)
    ride(0, -80)
    expect(trickView(at(0, 0, 400)).backing).toBeGreaterThan(10)
  })

  it("takes the enemy's own trait off its group", () => {
    const body = new THREE.Object3D()
    expect(trickKill('crow', body).trait).toBe(0)
    body.userData.trick = 0.5
    expect(trickKill('crow', body, 3)).toMatchObject({ type: 'crow', trait: 0.5, colour: 3 })
  })
})
