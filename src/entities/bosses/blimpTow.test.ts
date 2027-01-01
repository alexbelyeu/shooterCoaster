import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BLIMP_PRIZE } from '@/levels/scoring'
import { BLIMP_HATCH } from './blimpMotion.hot'
import { BELLY_DOWN, CREW_LOBS, flyBeat, BLIMP_HOOK, grappleReach, hookPoint, stretchGrapple } from './blimpTow.hot'

describe('the grapple before the catch (#1888)', () => {
  const from = 0.87
  const drop = 0.03

  it('is reeled in until its drop, comes down the whole way through it and is on the car as the rails end', () => {
    expect(grappleReach(from - drop - 0.01, from, drop)).toBe(0)
    expect(grappleReach(from - drop, from, drop)).toBe(0)
    const mid = grappleReach(from - drop / 2, from, drop)
    expect(mid).toBeGreaterThan(0.3)
    expect(mid).toBeLessThan(0.7)
    expect(grappleReach(from - 1e-6, from, drop)).toBeGreaterThan(0.99)
    expect(grappleReach(from, from, drop)).toBe(1)
    expect(grappleReach(from + 0.02, from, drop)).toBe(1)
    let last = 0
    for (let i = 0; i <= 50; i++) {
      const r = grappleReach(from - drop + (drop * i) / 50, from, drop)
      expect(r).toBeGreaterThanOrEqual(last)
      last = r
    }
  })

  it('takes the car over its nose: over the eye and ahead of it along the heading', () => {
    const eye = new THREE.Vector3(10, 50, -20)
    const at = hookPoint(new THREE.Vector3(), eye, 0, -1, 30)
    expect(at.y - eye.y).toBeCloseTo(BLIMP_HOOK.up * 30)
    expect(eye.z - at.z).toBeCloseTo(BLIMP_HOOK.ahead * 30)
    expect(at.x).toBe(eye.x)
    // Low over the nose: inside an 80° vertical view whether the car is pitched 20° down or up.
    const elevation = Math.atan2(at.y - eye.y, eye.z - at.z)
    expect(elevation).toBeGreaterThan(0)
    expect(elevation).toBeLessThan((18 * Math.PI) / 180)
  })

  it('hangs the hook on the line\'s end, turned with it', () => {
    const line = new THREE.Object3D()
    const hook = new THREE.Object3D()
    const from = new THREE.Vector3(0, 100, 0)
    const to = new THREE.Vector3(0, 0, -100)
    stretchGrapple(line, from, to, 0.5, hook)
    expect(line.position.toArray()).toEqual(from.toArray())
    expect(line.scale.y).toBeCloseTo(Math.hypot(100, 100) / 2)
    expect(hook.position.distanceTo(new THREE.Vector3(0, 50, -50))).toBeLessThan(1e-9)
    expect(hook.quaternion.equals(line.quaternion)).toBe(true)
    // The line's +y runs from the gondola to the car.
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(line.quaternion)
    expect(dir.distanceTo(to.clone().sub(from).normalize())).toBeLessThan(1e-9)
  })
})

describe('the fight over the tow changes as it goes (#2359)', () => {
  const beatAt = (u: number, weight = 1, centre = 0, low = 0) => {
    const at = new THREE.Vector3()
    const turn = flyBeat(at, u, weight, 0, -1, centre, low, low * BELLY_DOWN.turn)
    return { ahead: -at.z, up: at.y, right: at.x, turn }
  }

  it('catches and sets the car down on its tow place', () => {
    for (const u of [0, 0.05, 0.9, 1]) {
      const b = beatAt(u, 1, 300)
      expect(Math.hypot(b.ahead, b.up, b.right, b.turn)).toBeCloseTo(0)
    }
  })

  it('swoops in nose first, climbs off tail first, then drops low in front of the car', () => {
    const [swoop, climb, drop] = [0.19, 0.4, 0.6].map((u) => beatAt(u))
    expect(swoop.ahead).toBeLessThan(-150)
    expect(swoop.turn).toBeLessThan(-0.7)
    expect(climb.ahead).toBeGreaterThan(150)
    expect(climb.turn).toBeGreaterThan(0.7)
    expect(drop.ahead).toBeLessThan(-150)
    expect(drop.up).toBeLessThan(swoop.up)
  })

  it('never jumps, and stops fighting once it is beaten', () => {
    let last = beatAt(0)
    for (let u = 0.005; u <= 1; u += 0.005) {
      const b = beatAt(u)
      expect(Math.hypot(b.ahead - last.ahead, b.up - last.up, b.right - last.right)).toBeLessThan(25)
      last = b
    }
    expect(beatAt(0.6, 0).ahead).toBeCloseTo(0)
  })

  it('comes down near and turned for the set-down, whatever beat it is on (#3329)', () => {
    for (const u of [0.6, 0.75, 1]) {
      const b = beatAt(u, 1, 0, 1)
      expect([b.ahead, b.up, b.turn]).toEqual([BELLY_DOWN.ahead, BELLY_DOWN.up, BELLY_DOWN.turn].map((v) => expect.closeTo(v)))
    }
  })

  it('turns about the point the rider looks at', () => {
    const centre = 300
    const { ahead, right, turn } = beatAt(0.4, 1, centre)
    const plain = beatAt(0.4)
    // Its local x `centre` in the world, less where that was before the turn.
    expect(ahead + centre * Math.sin(turn)).toBeCloseTo(plain.ahead)
    expect(right + centre * Math.cos(turn)).toBeCloseTo(plain.right + centre)
  })

  it('has its crew lob balloons, in order, while its hatch is shut the first two times', () => {
    expect([...CREW_LOBS].sort((a, b) => a - b)).toEqual([...CREW_LOBS])
    for (const n of [0, 1]) {
      const from = n * BLIMP_HATCH.period + BLIMP_HATCH.openS
      expect(CREW_LOBS.filter((t) => t >= from && t < from + BLIMP_HATCH.period - BLIMP_HATCH.openS).length).toBeGreaterThanOrEqual(3)
    }
    expect(CREW_LOBS.length).toBeLessThan(BLIMP_PRIZE.count / 2)
  })
})
