import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { TRICKS, type TrickKill, type WorldTrick } from '@/combat/trickShots'
import { SNAPJAW } from '@/entities/enemies/snapjawMotion.hot'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { setRideBackwards } from '@/track/rideProgress.hot'

const wind = vi.hoisted(() => ({ now: 0 }))
vi.mock('@/combat/crosswind.hot', () => ({ windNow: () => wind.now }))

const files = import.meta.glob<WorldTrick>('./biomes/*/trick.ts', { import: 'trick', eager: true })
const trick = (world: string) => files[`./biomes/${world}/trick.ts`]

const PLAIN: TrickKill = { type: 'shark', at: { x: 0, y: 0, z: 0 }, colour: 0, trait: 0, freezes: true, depth: 300, leavesIn: Infinity }
const earned = (world: string, kill: Partial<TrickKill>) => trick(world).earned({ ...PLAIN, ...kill })

describe("the worlds' own tricks (#2734)", () => {
  it('have ten calls, none twice and none longer than the shared ones', () => {
    const calls = Object.values(files).map((t) => t.call)
    const shared = Object.values(TRICKS)
    expect(calls).toHaveLength(10)
    expect(new Set([...calls, ...shared]).size).toBe(calls.length + shared.length)
    for (const call of calls) expect(call.length, call).toBeLessThanOrEqual(Math.max(...shared.map((c) => c.length)))
  })

  it('Theme Park: two balloons of one colour, one after the other', () => {
    const shots = (...kills: Partial<TrickKill>[]) => kills.map((k) => earned('themePark', { type: 'balloon', ...k }))
    expect(shots({ colour: 2 }, { colour: 2 }, { colour: 2 }, { colour: 2 })).toEqual([false, true, false, true])
    expect(shots({ colour: 1 }, { colour: 3 }, { colour: 1 })).toEqual([false, false, false])
    expect(shots({ type: 'balloonAnimal', colour: 1 }, { colour: 1 }), 'a balloon animal has its own colours').toEqual([false, false])
    trick('themePark').reset?.()
    expect(shots({ colour: 1 }), 'a new run starts afresh').toEqual([false])
  })

  it('Desert: a crow on its way to a carcass, or at it', () => {
    expect(earned('desert', { type: 'crow', trait: 1 })).toBe(true)
    expect(earned('desert', { type: 'crow' })).toBe(false)
  })

  it('Ocean: a flying fish in the air, not at the surface', () => {
    const fish = (y: number) => earned('ocean', { type: 'flyingFish', at: { x: 0, y: WATER_Y + y, z: 0 } })
    expect([fish(0), fish(20)]).toEqual([false, true])
  })

  describe('Antarctica', () => {
    afterEach(() => unregisterCollisionTarget('ice'))
    it('one frozen beside a statue that still stands', () => {
      const near = { at: { x: 40, y: 0, z: 0 } }
      expect(earned('arctic', near)).toBe(false)
      const ice = new THREE.Vector3()
      registerCollisionTarget({ id: 'ice', getPosition: () => ice, radiusSq: 1, onHit: () => {}, kind: 'statue', drawnBy: null })
      expect(earned('arctic', near)).toBe(true)
      expect(earned('arctic', { ...near, freezes: false }), 'a kill that leaves no ice').toBe(false)
      expect(earned('arctic', { at: { x: 400, y: 0, z: 0 } })).toBe(false)
    })
  })

  it('Inferno: anything while the ride runs backwards', () => {
    setRideBackwards(true)
    expect(earned('volcanic', {})).toBe(true)
    setRideBackwards(false)
    expect(earned('volcanic', {})).toBe(false)
  })

  it('Climbing Gym: a dust bunny as it squashes on the floor', () => {
    expect([earned('gym', { type: 'dustBunny', trait: 0.1 }), earned('gym', { type: 'dustBunny' })]).toEqual([true, false])
  })

  it("Neon Metropolis: a spotter whose lamp hasn't found the car", () => {
    expect([earned('city', { type: 'hoverDrone', trait: 1 }), earned('city', { type: 'hoverDrone' })]).toEqual([true, false])
  })

  it('Jungle Ruins: a snapjaw with its mouth wide open', () => {
    expect([earned('jungle', { type: 'snapjaw', trait: SNAPJAW.open }), earned('jungle', { type: 'snapjaw', trait: SNAPJAW.open / 2 })]).toEqual([true, false])
  })

  it('Sky Harbour: a kite in a gust, from either side', () => {
    const kite = (now: number) => {
      wind.now = now
      return earned('sky', { type: 'kiteRaider' })
    }
    expect([kite(1), kite(-1), kite(0.1), kite(0)]).toEqual([true, true, false, false])
  })

  it('Haunted Mine: a bat no echo shows', () => {
    expect([earned('mine', { type: 'bat', trait: 1 }), earned('mine', { type: 'bat' })]).toEqual([true, false])
  })
})
