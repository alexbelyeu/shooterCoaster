import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildRideCar, type CarLivery } from './carLivery'
import { CAR_SWING, carDrop, carHeading } from './rideCar.hot'
import { MAX_FOV_KICK_DEG, fovForAspect, BASE_VERTICAL_FOV } from './cameraFov.hot'

const cars = Object.entries(import.meta.glob<CarLivery>('../levels/environments/biomes/*/car.ts', { import: 'car', eager: true }))

/** The share of the frame's height the car reaches up, level with the rails. */
function reach(geometry: THREE.BufferGeometry, fov: number, aspect: number): number {
  const p = geometry.attributes.position
  const tan = Math.tan((fov * Math.PI) / 360)
  let top = -Infinity
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < -1) top = Math.max(top, (p.getY(i) - carDrop(fov, aspect)) / (-p.getZ(i) * tan))
  return (1 + top) / 2
}

describe('the ride car', () => {
  it('has a livery in three worlds', () => expect(cars.length).toBeGreaterThanOrEqual(3))

  it.each(cars)('%s keeps to the bottom of the frame and the triangle budget', (_, livery) => {
    const geometry = buildRideCar(livery)
    expect(geometry.attributes.position.count / 3).toBeLessThanOrEqual(1500)
    for (const kick of [0, MAX_FOV_KICK_DEG]) expect(reach(geometry, BASE_VERTICAL_FOV + kick, 16 / 9)).toBeLessThanOrEqual(0.15)
    const phone = 390 / 844
    expect(reach(geometry, fovForAspect(BASE_VERTICAL_FOV, phone), phone)).toBeLessThanOrEqual(0.18)
    expect(reach(geometry, BASE_VERTICAL_FOV, 16 / 9)).toBeGreaterThan(0.07)
  })
})

describe('carHeading', () => {
  const up = new THREE.Vector3(0, 1, 0)
  const look = new THREE.Vector3(0, 0, -1)
  const turned = (x: number, y: number, z: number, steady = false) => {
    const view = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
    const car = carHeading(view, look, up, steady, new THREE.Quaternion())
    return new THREE.Euler().setFromQuaternion(view.invert().multiply(car), 'YXZ')
  }

  it('stays on the rails while the view leans a little', () => {
    expect(turned(0, 0, 0.02).z).toBeLessThan(-0.015)
    expect(turned(0.02, 0, 0).x).toBeLessThan(-0.015)
  })

  it('never turns past its swing, and hardly rises', () => {
    expect(turned(-0.5, 0, 0).x).toBeLessThan(CAR_SWING.rise)
    expect(turned(0.5, 0, 0).x).toBeGreaterThan(-CAR_SWING.drop)
    expect(Math.abs(turned(0, 1.5, 0).y)).toBeLessThan(CAR_SWING.yaw)
    expect(Math.abs(turned(0, 0, 1.5).z)).toBeLessThan(CAR_SWING.roll)
  })

  it('is fixed to the view when steady', () => {
    const e = turned(0.3, 0.2, 0.4, true)
    expect(Math.hypot(e.x, e.y, e.z)).toBeCloseTo(0)
  })

  it('goes over with an inversion', () => {
    const flipped = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI))
    const car = carHeading(flipped, look, new THREE.Vector3(0, -1, 0), false, new THREE.Quaternion())
    expect(car.angleTo(flipped)).toBeCloseTo(0)
  })
})
