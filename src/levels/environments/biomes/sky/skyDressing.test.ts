import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { shippedLevel } from '@/levels/shippedLevels'
import { LIGHTHOUSE, MAST } from './config'
import { skyLayout } from './skyLayout'
import { BUILDINGS, RIDE_SEEN, skyDressing, type Prop } from './skyDressing'

describe("Sky Harbour's dressed islands (#1754)", () => {
  const table = buildArcTable(createTrackCurve(shippedLevel('level9').track))
  const index = buildTrackIndex(table)
  const layout = skyLayout(table)
  const { props, ropes } = skyDressing(layout, table)
  const isleOf = (p: Prop) => layout.islands.findIndex((i) => Math.hypot(i.x - p.x, i.z - p.z) < i.radius * 1.05)
  /** Islands the ride passes, by index. */
  const seen = layout.islands.flatMap((i, n) => (n < layout.skyline && index.near(i.x, i.z, i.radius + RIDE_SEEN) ? [n] : []))

  it('puts the skyline at several depths out to the fog', () => {
    const far = layout.islands.slice(layout.skyline).map((i) => Math.hypot(i.x, i.z))
    expect(far.length).toBeGreaterThanOrEqual(15)
    expect(Math.min(...far)).toBeLessThan(3200)
    expect(Math.max(...far)).toBeGreaterThan(3900)
  })

  it('stands buildings of every kind and docks on the islands the ride passes', () => {
    const near = props.filter((p) => seen.includes(isleOf(p)))
    for (const kind of [...BUILDINGS, 'dock', 'crane', 'mast', 'terrace', 'pond'] as const) {
      expect(near.filter((p) => p.kind === kind).length, kind).toBeGreaterThanOrEqual(2)
    }
    expect(ropes.filter((r) => r.pennants).length).toBeGreaterThanOrEqual(6)
  })

  it('leaves no island the ride passes a bare plain', () => {
    for (const n of seen) {
      const on = props.filter((p) => isleOf(p) === n && p.kind !== 'root' && p.kind !== 'crag')
      expect(on.length, `island ${n}`).toBeGreaterThanOrEqual(6)
      expect(on.some((p) => BUILDINGS.includes(p.kind) || p.kind === 'terrace'), `island ${n}`).toBe(true)
    }
  })

  it('keeps everything off the rails and off the lighthouse and mooring mast', () => {
    for (const p of props) {
      if (p.kind === 'root') continue
      expect(index.near(p.x, p.z, 45), `${p.kind} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBe(false)
    }
    const town = props.filter((p) => isleOf(p) === 0 && p.kind !== 'root' && p.kind !== 'crag')
    expect(town.length).toBeGreaterThan(40)
    for (const p of town) {
      expect(Math.hypot(p.x - LIGHTHOUSE.x, p.z - LIGHTHOUSE.z)).toBeGreaterThan(LIGHTHOUSE.radius * 2)
      expect(Math.hypot(p.x - MAST.x, p.z - MAST.z)).toBeGreaterThan(100)
    }
  })

  it('stands what is on the turf inside its island', () => {
    for (const p of props.filter((q) => ['cottage', 'warehouse', 'customs', 'lamp', 'pond'].includes(q.kind) || (q.kind === 'terrace' && q.variant === 0))) {
      const isle = layout.islands[isleOf(p)]
      expect(Math.hypot(p.x - isle.x, p.z - isle.z)).toBeLessThan(isle.radius * 0.9)
      expect(p.y).toBe(isle.top)
    }
  })
})
