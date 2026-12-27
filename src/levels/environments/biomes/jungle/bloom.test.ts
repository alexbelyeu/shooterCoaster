import { describe, expect, it } from 'vitest'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { buildTrackIndex, trackFrameAt } from '@/levels/environments/shared/trackClearance'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import {
  BLOOM_CLEAR,
  bloomArches,
  bloomFlowers,
  bloomGrowth,
  bloomSpan,
  GLYPH_REST,
  glyphFlare,
  GUARDIAN_DUSK,
  guardianDusk,
  inClearing,
  NAVE_FLIES,
  NAVE_SHAFTS,
} from './bloom'
import { bloomGeometry } from './bloomGeometry'
import { BLOOM_FRONT } from './jungleShaders'
import { CLIFF, RIDE_EYE, TEMPLE_PASSAGE, templeToWorld } from './config'
import { fireflies, godRays, onTemple } from './jungleLayout'
import { tierHalfWidth } from './templeGeometry'

const level = shippedLevel('level8')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const span = bloomSpan(table, rideModel(level.track, table))
const arches = bloomArches(table, groundFn, span)
const flowers = bloomFlowers(table, groundFn, span)
const geometry = bloomGeometry(arches, flowers)
const position = geometry.getAttribute('position')

describe("the Guardian's dusk (#2621)", () => {
  it('leaves the ride before 36 s in daylight and is whole soon after he wakes', () => {
    const boss = level.boss!
    expect(guardianDusk(36)).toBe(0)
    expect(GUARDIAN_DUSK.from).toBeGreaterThanOrEqual(boss.at - BOSS_SPECS[boss.type].tell.seconds)
    expect(guardianDusk(boss.at + 3)).toBe(1)
    expect(guardianDusk(60)).toBe(1)
  })

  it('never cuts: no more than a twentieth of the way in a tenth of a second', () => {
    for (let t = 36; t < 46; t += 0.1) expect(guardianDusk(t + 0.1) - guardianDusk(t)).toBeLessThan(0.05)
  })
})

describe("level 8's Bloom (#1418)", () => {
  it('wakes as the car leaves the passage by its east door', () => {
    const f = trackFrameAt(table, span.wake)
    const door = templeToWorld(tierHalfWidth(0), TEMPLE_PASSAGE.z)
    expect(Math.hypot(f.x - door.x, f.z - door.z)).toBeLessThan(150)
    expect(span.wake).toBeLessThan(span.from)
    expect(span.from).toBeLessThan(span.grown)
    expect(span.grown).toBeLessThan(span.to)
  })

  it('grows from nothing before the east door to all of it once grown, and stays grown', () => {
    expect(bloomGrowth(span, span.wake - 1)).toBe(0)
    expect(bloomGrowth(span, span.grown)).toBe(1)
    expect(bloomGrowth(span, table.length)).toBe(1)
    let was = 0
    for (let d = span.wake; d <= span.grown; d += 20) {
      const g = bloomGrowth(span, d)
      expect(g).toBeGreaterThanOrEqual(was)
      was = g
    }
    const grow = geometry.getAttribute('aGrow')
    let latest = 0
    for (let i = 0; i < grow.count; i++) latest = Math.max(latest, grow.getX(i))
    expect(latest + BLOOM_FRONT).toBeLessThanOrEqual(1)
  })

  it("flares the temple's glyphs at the east door and leaves them glowing", () => {
    expect(glyphFlare(span, span.wake - 1)).toBe(0)
    expect(glyphFlare(span, span.wake)).toBe(1)
    expect(glyphFlare(span, span.flareEnd)).toBeCloseTo(GLYPH_REST)
    expect(glyphFlare(span, table.length)).toBeCloseTo(GLYPH_REST)
  })

  it('closes a nave over the east valley and the helix', () => {
    expect(arches.length).toBeGreaterThanOrEqual(20)
    const over = (from: number, to: number) =>
      arches.filter((a) => {
        const crown = a.points[a.points.length >> 1]
        for (let i = 0; i < table.count; i++) {
          if (table.s[i] >= from && table.s[i] <= to && Math.hypot(table.x[i] - crown.x, table.z[i] - crown.z) < 12) return true
        }
        return false
      }).length
    expect(over(span.from, span.grown)).toBeGreaterThanOrEqual(8)
    expect(over(span.grown, span.to)).toBeGreaterThanOrEqual(8)
    expect(flowers.length).toBeGreaterThanOrEqual(20)
    expect(godRays(table, groundFn, NAVE_SHAFTS, span.from, span.to).length).toBeGreaterThanOrEqual(5)
    expect(fireflies(table, groundFn, NAVE_FLIES, span.from, span.to).length).toBeGreaterThan(200)
  })

  it("keeps everything grown out of the ride's envelope on every stretch, the jump's flight and the helix's other turn included", () => {
    const index = buildTrackIndex(table)
    let worst = Infinity
    for (let v = 0; v < position.count; v++) {
      const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)]
      index.near(x, z, BLOOM_CLEAR.lateral, (i) => {
        worst = Math.min(worst, y - (table.y[i] + RIDE_EYE))
        return false
      })
    }
    expect(worst).toBeGreaterThan(2)
  })

  it("leaves the Guardian's clearing open and stands clear of the temple and the falls' cliff", () => {
    const sight = trackFrameAt(table, span.to)
    for (let v = 0; v < position.count; v += 3) {
      const p = { x: position.getX(v), y: position.getY(v), z: position.getZ(v) }
      expect(inClearing(sight, p)).toBe(false)
      expect(onTemple(p.x, p.z, 0)).toBe(false)
      expect(Math.hypot(p.x - CLIFF.x, p.z - CLIFF.z)).toBeGreaterThan(CLIFF.radius * 1.1)
    }
  })
})
