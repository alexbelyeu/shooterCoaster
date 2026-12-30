import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { SUN_BREAK } from './cloudParting'
import { islandGeometry } from './skyGeometry'
import { WIND_ISLES, windIsleAt } from './windIslands.hot'

const { track } = shippedLevel('level9')
const table = buildArcTable(createTrackCurve(track))
const eye = getTrackDimensions(track).eyeHeight
const at = (t: number) => {
  const out = { x: 0, y: 0, z: 0 }
  return { isle: windIsleAt(out, t), ...out }
}
/** The car's place at track parameter `t`, and which way it heads in plan. */
function car(t: number) {
  const i = Array.from(table.t).findIndex((v) => v >= t)
  const dx = table.x[i + 1] - table.x[i]
  const dz = table.z[i + 1] - table.z[i]
  const run = Math.hypot(dx, dz)
  return { x: table.x[i], y: table.y[i] + eye, z: table.z[i], dx: dx / run, dz: dz / run }
}

describe('the loose islands the wind brings down (#3143)', () => {
  it('come one after another, the last gone before the Kite Fortress', () => {
    WIND_ISLES.forEach((isle, i) => {
      expect(isle.to).toBeGreaterThan(isle.from)
      expect(isle.until).toBeGreaterThan(isle.to)
      expect(WIND_ISLES[i + 1]?.from ?? SUN_BREAK.from).toBeGreaterThan(isle.until)
    })
    expect(at(0).isle).toBeUndefined()
    expect(at(SUN_BREAK.from).isle).toBeUndefined()
  })

  it('come in from out of the view, and are behind the car when they go', () => {
    for (const { from, until, radius } of WIND_ISLES) {
      const start = at(from)
      const eyeAt = car(from)
      const ahead = (start.x - eyeAt.x) * eyeAt.dx + (start.z - eyeAt.z) * eyeAt.dz
      const offLook = Math.acos(ahead / Math.hypot(start.x - eyeAt.x, start.y - eyeAt.y, start.z - eyeAt.z))
      expect((offLook * 180) / Math.PI).toBeGreaterThan(50)
      const end = at(until)
      const gone = car(until)
      expect((end.x - gone.x) * gone.dx + (end.z - gone.z) * gone.dz).toBeLessThan(radius)
    }
  })

  it('keep their rock off the car, coming and hanging', () => {
    const rock = islandGeometry().attributes.position
    for (const { from, until } of WIND_ISLES) {
      let nearest = Infinity
      for (let t = from; t < until; t += (until - from) / 8) {
        const { isle, x, y, z } = at(t)
        if (!isle) continue
        for (let v = 0; v < rock.count; v += 3) {
          // Turned a quarter turn, as Features draws it
          const vx = x - rock.getZ(v) * isle.radius
          const vy = y + rock.getY(v) * isle.radius * isle.tall
          const vz = z + rock.getX(v) * isle.radius
          for (let i = 0; i < table.count; i += 4) nearest = Math.min(nearest, Math.hypot(table.x[i] - vx, table.y[i] + eye - vy, table.z[i] - vz))
        }
      }
      expect(nearest).toBeGreaterThan(40)
    }
  })
})
