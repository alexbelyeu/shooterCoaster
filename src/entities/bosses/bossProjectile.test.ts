import { describe, expect, it } from 'vitest'
import { lobAt, lobSpent, passedCamera, type LobFlight } from './bossProjectile.hot'
import type { Point3 } from '@/utils/vec3'

const FLIGHT: LobFlight = { flightS: 2, arc: 240, side: 90, drop: 15, overshoot: 0.12, pool: 4 }

describe('bossProjectile', () => {
  it('lobs from the throw to the rider over an arc and keeps going past', () => {
    const out: Point3 = { x: 0, y: 0, z: 0 }
    const from: Point3 = { x: 0, y: 600, z: 0 }
    const to: Point3 = { x: 1000, y: 0, z: 0 }
    expect(lobAt(out, from, to, 0, FLIGHT.arc)).toEqual(from)
    expect(lobAt(out, from, to, 1, FLIGHT.arc)).toEqual(to)
    expect(lobAt(out, from, to, 0.5, FLIGHT.arc).y).toBeCloseTo(300 + FLIGHT.arc)
    expect(lobAt(out, from, to, 1.1, FLIGHT.arc).x).toBeGreaterThan(1000)
  })

  it('passes the rider once, then is spent after its overshoot', () => {
    expect(passedCamera(0.9, 1.01)).toBe(true)
    expect(passedCamera(1.01, 1.05)).toBe(false)
    expect(lobSpent(FLIGHT, 1.1)).toBe(false)
    expect(lobSpent(FLIGHT, 1.12)).toBe(true)
  })
})
