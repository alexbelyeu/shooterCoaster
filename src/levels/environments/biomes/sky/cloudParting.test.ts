import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { rideModel } from '@/track/ridePhysics'
import { shippedLevel } from '@/levels/shippedLevels'
import { HANG, ROC } from '@/entities/bosses/stormRocMotion.hot'
import { partingTimes } from '@/levels/environments/shared/partingTimes'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { NIGHT_ATMOSPHERES } from '@/levels/environments/nightPreset'
import { DUSK } from '@/levels/environments/shared/dusk'
import { EDGE, EDGE_FRAY, PARTING, SUN_BREAK, holeEdge, holeRadius, sunBreak, tearsNow } from './cloudParting'
import { createCloudSeaMaterial } from './cloudSea'
import { CLOUD_Y } from './config'

describe('the clouds part (#1400)', () => {
  const track = shippedLevel('level9').track
  const table = buildArcTable(createTrackCurve(track))
  const times = partingTimes(track, table)!
  const plan = rideModel(track, table).plan!
  /** The table's sample nearest track parameter `t`. */
  const at = (t: number) => {
    let i = 0
    while (i < table.count - 1 && table.t[i] < t) i++
    return i
  }
  const fromCentre = (i: number) => Math.hypot(table.x[i] - PARTING.x, table.z[i] - PARTING.z)
  const angleOf = (x: number, z: number) => Math.atan2(z - PARTING.z, x - PARTING.x)

  it('tears as the car lands the jump and is full at the corkscrew, 31 s', () => {
    const landing = track.mechanics!.find((m) => m.kind === 'jumpGap')!
    expect(times.tear).toBeGreaterThan(0.4)
    expect(times.full).toBeGreaterThan(times.tear)
    // The landing is on the far jump isle, and the full hole on the corkscrew's beat (31 s)
    expect(Math.abs(table.z[at(times.tear)] - (PARTING.z + 330))).toBeLessThan(200)
    expect(landing.to).toBeLessThan(track.rideV2!.beats![1].at)
    expect(track.rideV2!.beats!.find((b) => b.second === 31)!.at).toBeCloseTo(table.s[at(times.full)] / table.length, 2)
    expect(plan.landed[1]).toBeCloseTo(31, 0)
  })

  it('holds 0 before the tear, races outward, and is full from the corkscrew on', () => {
    expect(holeRadius(times, 0)).toBe(0)
    expect(holeRadius(times, times.tear)).toBe(0)
    expect(holeRadius(times, times.full)).toBe(PARTING.radius)
    expect(holeRadius(times, 0.99)).toBe(PARTING.radius)
    const span = times.full - times.tear
    let last = 0
    for (let k = 1; k <= 20; k++) {
      const r = holeRadius(times, times.tear + (span * k) / 20)
      expect(r).toBeGreaterThan(last)
      last = r
    }
    // Over half the hole in the first quarter of the way: it races out from under the car, then keeps widening
    expect(holeRadius(times, times.tear + span * 0.25)).toBeGreaterThan(PARTING.radius / 2)
  })

  it('has a closed ragged ring for an edge: never pinched, never round, joined round the circle', () => {
    const shares = EDGE.reduce((sum, [, s]) => sum + s, 0)
    expect(shares + EDGE_FRAY).toBeLessThan(0.25)
    const edges = Array.from({ length: 720 }, (_, i) => holeEdge(1, -Math.PI + (i * 2 * Math.PI) / 720))
    expect(Math.min(...edges)).toBeGreaterThan(1 - shares - 1e-9)
    expect(Math.max(...edges)).toBeLessThan(1 + shares + 1e-9)
    expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(0.15)
    expect(holeEdge(1, -Math.PI)).toBeCloseTo(holeEdge(1, Math.PI), 9)
    // Every frequency whole, so the ring closes on itself
    for (const [f] of EDGE) expect(Number.isInteger(f)).toBe(true)
  })

  it('hangs the rest of the ride over the drop: every rail from the landing on is well inside the full hole', () => {
    let tightest = Infinity
    for (let i = at(times.tear); i < table.count; i++) {
      const edge = holeEdge(PARTING.radius, angleOf(table.x[i], table.z[i])) * (1 - EDGE_FRAY)
      tightest = Math.min(tightest, edge - fromCentre(i))
    }
    expect(tightest).toBeGreaterThan(300)
  })

  it("puts the Storm Roc's rise ahead of the helix's end inside the hole, from under the clouds", () => {
    const end = track.rideV2!.beats!.find((b) => b.second === 40)!.at
    const i = at(end)
    const dx = table.x[i + 4] - table.x[i]
    const dz = table.z[i + 4] - table.z[i]
    const l = Math.hypot(dx, dz)
    const x = table.x[i] + (dx / l) * ROC.ahead
    const z = table.z[i] + (dz / l) * ROC.ahead
    expect(Math.hypot(x - PARTING.x, z - PARTING.z)).toBeLessThan(holeEdge(PARTING.radius, angleOf(x, z)) * (1 - EDGE_FRAY) - 100)
    // It starts well under the cloud sea's top, so it is seen rising up through the hole
    expect(table.y[i] + ROC.ahead * HANG[0][2] - ROC.riseDepth).toBeLessThan(CLOUD_Y - 400)
  })

  it('roars and shakes only as the hole opens during play, never on a run that starts with it open', () => {
    const opening = holeRadius(times, times.tear + 0.001)
    expect(tearsNow(0, opening, true)).toBe(true)
    // Boss Rush's level 9 stage starts past the corkscrew: the hole is full on its first frame.
    expect(tearsNow(0, holeRadius(times, times.full + 0.01), true)).toBe(false)
    // A Boss Rush stage, or a restart, frozen mid-opening under Ready / GO.
    expect(tearsNow(0, opening, false)).toBe(false)
    // Already tearing: once only.
    expect(tearsNow(opening, holeRadius(times, times.tear + 0.002), true)).toBe(false)
    expect(tearsNow(0, 0, true)).toBe(false)
  })

  it('breaks the sun out behind the Kite Fortress by the 40 s beat he arrives on, and not before (#2622)', () => {
    const arrival = tAtDistance(table, track.rideV2!.beats!.find((b) => b.second === 40)!.at * table.length)
    expect(arrival - SUN_BREAK.from).toBeLessThan(0.03)
    expect(SUN_BREAK.to).toBeGreaterThan(arrival)
    expect(sunBreak(SUN_BREAK.from)).toBe(0)
    expect(sunBreak(SUN_BREAK.to)).toBe(1)
    expect(sunBreak(0.99)).toBe(1)
  })

  it('turns the cloud sea gold by day and never on a Night Ride (#2622)', () => {
    const gold = (atmosphere: typeof ATMOSPHERES.sky) => {
      const material = createCloudSeaMaterial(atmosphere)
      const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' }
      material.onBeforeCompile(shader as never, null as never)
      material.dispose()
      return shader.uniforms.uGold
    }
    expect(gold(ATMOSPHERES.sky)).toBe(DUSK)
    expect(NIGHT_ATMOSPHERES.sky!.dusk).toBeUndefined()
    expect(gold(NIGHT_ATMOSPHERES.sky!)).toEqual({ value: 0 })
  })
})
