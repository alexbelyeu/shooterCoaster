import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { shippedLevel } from '@/levels/shippedLevels'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { RAVINE } from './config'
import { bridgeSlots, CUT_WINDOW, crossedTo, deckPoint, HANG, letGo, restPose, ROPE_BRIDGE, ropesOpen, swingBridge, SWING } from './ropeBridge'
import { BRIDGE, board, leave, ropesArmed, type Rider } from './ropeBridge.hot'

const track = shippedLevel('level8').track
const curve = createTrackCurve(track)
const ground = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const jump = track.mechanics!.find((m) => m.kind === 'jumpGap')!
const p = { x: 0, y: 0, z: 0 }

/** Every pose the swing passes through, a frame at a time, and the rest pose. */
const poses = Array.from({ length: 300 }, (_, i) => ({ ...swingBridge(i / 60 - 0.1, restPose()) }))

describe("level 8's rope bridge (#1417)", () => {
  it('stands on both rims of the ravine, across its floor', () => {
    for (const { z, y } of [ROPE_BRIDGE.near, ROPE_BRIDGE.far]) {
      for (const side of [-1, 1]) expect(Math.abs(ground(ROPE_BRIDGE.x + side * ROPE_BRIDGE.halfWidth, z) - y)).toBeLessThan(25)
    }
    const mid = deckPoint(restPose(), 0.5, 0, 0, p)
    expect(ground(mid.x, mid.z)).toBe(RAVINE.y)
    expect(mid.y - RAVINE.y).toBeGreaterThan(250)
  })

  it('hangs from its anchors with its belly down at rest', () => {
    const near = { ...deckPoint(restPose(), 0, 0, 0, p) }
    const far = { ...deckPoint(restPose(), 1, 0, 0, p) }
    expect(near.y).toBeCloseTo(ROPE_BRIDGE.near.y)
    expect(near.z).toBeCloseTo(ROPE_BRIDGE.near.z)
    expect(far.y).toBeCloseTo(ROPE_BRIDGE.far.y)
    expect(far.z).toBeCloseTo(ROPE_BRIDGE.far.z)
    const mid = deckPoint(restPose(), 0.5, 0, 0, p)
    expect((near.y + far.y) / 2 - mid.y).toBeCloseTo(ROPE_BRIDGE.sag)
  })

  it('swings down from the far anchor into the gorge and settles hanging, its far end never moving', () => {
    expect(poses[0]).toEqual({ angle: 0, sag: 1 })
    let low = Infinity
    for (const pose of poses) {
      const far = deckPoint(pose, 1, 0, 0, p)
      expect(far.y).toBeCloseTo(ROPE_BRIDGE.far.y)
      expect(far.z).toBeCloseTo(ROPE_BRIDGE.far.z)
      low = Math.min(low, deckPoint(pose, 0, 0, 0, p).y)
      expect(pose.angle).toBeLessThan(HANG + SWING.overshoot + 1e-9)
      expect(deckPoint(pose, 0, 0, 0, p).y).toBeGreaterThan(RAVINE.y)
    }
    const hung = swingBridge(10, restPose())
    expect(hung.angle).toBeCloseTo(HANG, 3)
    expect(hung.sag).toBe(0)
    const end = deckPoint(hung, 0, 0, 0, { x: 0, y: 0, z: 0 })
    expect(end.z).toBeCloseTo(ROPE_BRIDGE.far.z)
    expect(low).toBeLessThan(ROPE_BRIDGE.far.y - 250)
  })

  it("never comes near the car's flight over the gap, at rest or swinging", () => {
    let closest = Infinity
    for (let i = 0; i <= 60; i++) {
      const c = curve.getPointAt(jump.from + ((jump.to - jump.from) * i) / 60)
      for (const pose of poses) {
        for (let u = 0; u <= 1; u += 0.05) {
          for (const v of [-1, 1]) {
            const d = deckPoint(pose, u, v, ROPE_BRIDGE.rail, p)
            closest = Math.min(closest, Math.hypot(d.x - c.x, d.y - c.y, d.z - c.z))
          }
        }
      }
    }
    expect(closest).toBeGreaterThan(80)
  })

  it('spreads a pack along the span, on alternate sides, clear of the near end', () => {
    const slots = bridgeSlots(6, createRng(7))
    expect(slots.every((s) => s.u >= 0.3 && s.u <= 0.95 && Math.abs(s.v) <= 0.45)).toBe(true)
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].u - slots[i - 1].u).toBeGreaterThan(0.03)
      expect(Math.sign(slots[i].v)).toBe(-Math.sign(slots[i - 1].v))
    }
  })

  it('lets the near riders go first, all before the deck hangs', () => {
    expect(letGo(0.3)).toBeLessThan(letGo(0.9))
    expect(letGo(0.95)).toBeLessThan(HANG)
  })

  it('crosses slowly while the cut is open, so no rider is off before the jump; hurried, all are off soon after', () => {
    expect(crossedTo(0.3, 4, 0)).toBeGreaterThan(0)
    expect(crossedTo(0.95, 6, 2)).toBeLessThan(0.95 - 0.4)
    expect(crossedTo(0.95, 9, 5)).toBeLessThanOrEqual(0)
  })

  it('opens the cut for the run down to the jump’s booster', () => {
    const closeT = (jump as { boostFrom?: number }).boostFrom ?? jump.from
    expect(ropesOpen(closeT - 0.01, closeT)).toBe(true)
    expect(ropesOpen(closeT, closeT)).toBe(false)
    expect(ropesOpen(closeT - CUT_WINDOW - 0.01, closeT)).toBe(false)
  })
})

describe("the rope bridge's riders (#1538)", () => {
  const closeT = (jump as { boostFrom?: number }).boostFrom ?? jump.from
  const inWindow = closeT - CUT_WINDOW / 2
  const pack = (n: number): Rider[] => Array.from({ length: n }, () => ({ deck: 'waiting' }))

  it('arms the ropes only while a rider is on the deck: none before the pack boards, none once every rider is shot', () => {
    Object.assign(BRIDGE, { aboard: 0, cuts: 0, cutAt: -1, closedAt: -1 })
    const riders = pack(6)
    expect(ropesArmed(inWindow, closeT)).toBe(false)
    for (const r of riders) board(r)
    expect(BRIDGE.aboard).toBe(6)
    expect(ropesArmed(inWindow, closeT)).toBe(true)
    // Each shot one leaves as it is hit, and again (a no-op) as it unmounts.
    for (const r of riders) {
      leave(r)
      leave(r)
    }
    expect(BRIDGE.aboard).toBe(0)
    expect(ropesArmed(inWindow, closeT)).toBe(false)
  })

  it('counts each rider once: boarding every frame, gone for good once off, a cleanup before boarding ignored', () => {
    Object.assign(BRIDGE, { aboard: 0, cuts: 0, cutAt: -1, closedAt: -1 })
    const [a, b, c] = pack(3)
    board(a)
    board(a)
    board(b)
    leave(b)
    board(b)
    leave(c)
    expect(BRIDGE.aboard).toBe(1)
    board(c)
    leave(c)
    expect(BRIDGE.aboard).toBe(1)
    expect(ropesArmed(inWindow, closeT)).toBe(true)
    BRIDGE.cutAt = 12
    expect(ropesArmed(inWindow, closeT)).toBe(false)
    leave(a)
    expect(BRIDGE.aboard).toBe(0)
  })
})
