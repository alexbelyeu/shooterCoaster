import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { skyLayout } from './skyLayout'
import { distanceToFall, easeSpray, sprayTarget } from './fallSpray'

describe("the waterfall near miss's spray on the lens (#1276)", () => {
  const track = shippedLevel('level9').track
  const table = buildArcTable(createTrackCurve(track))
  const eye = getTrackDimensions({ scalar: track.scalar }).eyeHeight
  const { falls } = skyLayout(table)
  const spray = (fall: (typeof falls)[number]) =>
    Array.from({ length: table.count }, (_, i) => sprayTarget(distanceToFall(table.x[i], table.y[i] + eye, table.z[i], fall)))

  it("wets the lens fully beside FALL_ISLE's fall, on one short stretch of the climb", () => {
    const wet = spray(falls[0])
    expect(Math.max(...wet)).toBe(1)
    const first = wet.findIndex((w) => w > 0)
    const last = wet.length - 1 - [...wet].reverse().findIndex((w) => w > 0)
    expect(wet.slice(first, last + 1).every((w) => w > 0)).toBe(true)
    expect(table.s[last] - table.s[first]).toBeLessThan(700)
  })

  it('never reaches the seat from any other fall', () => {
    const others = falls.slice(1).map((f) => Math.max(...spray(f)))
    expect(Math.max(...others)).toBe(0)
  })

  it('measures the distance to the sheet, not its lip', () => {
    const fall = { x: 0, z: 0, top: 100, width: 40, length: 300, yaw: 0, isle: 1 }
    expect(distanceToFall(0, 50, 30, fall)).toBeCloseTo(30)
    expect(distanceToFall(50, 50, 0, fall)).toBeCloseTo(30)
    expect(distanceToFall(0, 140, 0, fall)).toBeCloseTo(40)
  })

  it('wets fast and dries slowly', () => {
    let level = 0
    for (let k = 0; k < 18; k++) level = easeSpray(level, 1, 1 / 60)
    expect(level).toBeGreaterThan(0.8)
    for (let k = 0; k < 18; k++) level = easeSpray(level, 0, 1 / 60)
    expect(level).toBeGreaterThan(0.5)
  })
})
