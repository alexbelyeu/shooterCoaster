import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { trackFrameAt } from '../../shared/trackClearance'
import { ARCTIC_TRACK } from './arcticTrack'
import { buildIceCaveGeometry, iceCaveCrown, iceCaveSpan } from './iceCaveGeometry'

const table = buildArcTable(createTrackCurve(ARCTIC_TRACK))
const span = iceCaveSpan(table, ARCTIC_TRACK.darkSections!.find((s) => s.look === 'ice')!)
const mouth = trackFrameAt(table, span.fromS)
const { shell } = buildIceCaveGeometry(table, span, () => mouth.y - 60)
const position = shell.getAttribute('position')
const glow = shell.getAttribute('aEmissive')

const BACKLIGHT_BLUE = 0.5

/** The shell's vertices in the mouth's frame: across the rails, along them from the lip, over them, and how blue they glow. */
const vertices = Array.from({ length: position.count }, (_, i) => {
  const [dx, dz] = [position.getX(i) - mouth.x, position.getZ(i) - mouth.z]
  return { across: dx * mouth.tz - dz * mouth.tx, along: dx * mouth.tx + dz * mouth.tz, over: position.getY(i) - mouth.y, glow: glow.getZ(i) }
})

describe("the ice cave's mouth (#3174)", () => {
  it('hangs nothing lower than the lip over the rails: the near miss is as it was', () => {
    const overRails = vertices.filter((v) => Math.abs(v.across) < 100 && v.along < 140)
    expect(overRails.length).toBeGreaterThan(100)
    expect(Math.min(...overRails.map((v) => v.over))).toBeGreaterThanOrEqual((1 - 0.06) * iceCaveCrown(0) - 0.5)
  })

  it('glows brightest where the rails go in, and no more than the backlit vault outside its brow', () => {
    const lit = vertices.filter((v) => v.glow > BACKLIGHT_BLUE && v.along < 140)
    const brightest = lit.reduce((a, b) => (b.glow > a.glow ? b : a))
    expect(Math.hypot(brightest.across, brightest.along)).toBeLessThan(60)
    expect(Math.max(...lit.map((v) => Math.abs(v.across)))).toBeLessThan(170)
  })
})
