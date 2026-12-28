import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { getTunnelDims, withTunnels } from '@/track/setPieces'
import {
  createHeightFunction,
  createTerrainSurface,
  getTerrainMeshSize,
  sampleTrackPath,
} from '@/utils/terrainNoise'
import { trackFrameAt } from '../../shared/trackClearance'
import { LAKE, LANES } from './fairground'
import { planThemePark } from './layout'
import { buildRailFolk } from './railFolk'
import { ARCH_BOARD_HEIGHT, ARCH_HALF_SPAN, FLAG_DROP, PATH_HALF_WIDTH, PATH_RIDES, RIDES, STALL_DEPTH, STALL_WIDTH, TENT_SINK } from './parkSpec'

const level = shippedLevel('level1')
const curve = createTrackCurve(level.track)
const scale = getTrackDimensions(level.track).trackScale
const table = withTunnels(buildArcTable(curve), level.track.tunnels, scale)
const heightFn = createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t)))
const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize('themePark'))
const layout = planThemePark(table, heightFn, groundFn)
const promenades = layout.walks.slice(0, -LANES.length)
const eye = getTrackDimensions(level.track).eyeHeight

/** Track samples within `r` (XZ) of a point. */
function trackNear(x: number, z: number, r: number): number[] {
  const out: number[] = []
  for (let i = 0; i < table.count; i++) {
    if ((table.x[i] - x) ** 2 + (table.z[i] - z) ** 2 < r * r) out.push(i)
  }
  return out
}

/** Something hanging between yBottom and yTop must pass well above the rider or well below the track. */
function clearsRider(x: number, z: number, yBottom: number, yTop: number, r = 6) {
  for (const i of trackNear(x, z, r)) {
    const y = table.y[i]
    const above = yBottom >= y + eye + 8
    const below = yTop <= y - 10
    if (!above && !below) return false
  }
  return true
}

interface Footprint {
  kind: string
  x: number
  z: number
  r: number
  /** Stalls only: checked as their rectangle against round props. */
  yaw?: number
}

const STALL_HALF_DIAGONAL = Math.hypot(STALL_WIDTH, STALL_DEPTH) / 2

/** Sizes as drawn in Decorations.tsx / Midway.tsx. */
function footprints(): Footprint[] {
  const round = (kind: string, r: number) => (p: { x: number; z: number }) => ({ kind, x: p.x, z: p.z, r })
  return [
    ...RIDES.map((r) => ({ kind: r.kind, x: r.x, z: r.z, r: r.radius })),
    ...layout.stalls.map((s) => ({ kind: 'stall', x: s.x, z: s.z, r: STALL_HALF_DIAGONAL, yaw: s.yaw })),
    ...layout.tents.map((t) => ({ kind: 'tent', x: t.x, z: t.z, r: 25 * (t.scale ?? 1) })),
    ...layout.lightPoles.map(round('light pole', 1)),
    ...layout.buntingPoles.map(round('bunting pole', 1)),
    ...layout.flagPoles.map(round('flag pole', 1)),
  ]
}

function overlaps(a: Footprint, b: Footprint): boolean {
  const stall = a.yaw !== undefined ? a : b
  const disc = stall === a ? b : a
  if (stall.yaw === undefined || disc.yaw !== undefined) return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r
  // Inverse of layout.ts pushLocal: the disc's centre in the stall's frame.
  const c = Math.cos(stall.yaw)
  const s = Math.sin(stall.yaw)
  const dx = disc.x - stall.x
  const dz = disc.z - stall.z
  const lx = dx * c - dz * s
  const lz = dx * s + dz * c
  const ex = lx - Math.max(-STALL_WIDTH / 2, Math.min(STALL_WIDTH / 2, lx))
  const ez = lz - Math.max(-STALL_DEPTH / 2, Math.min(STALL_DEPTH / 2, lz))
  return Math.hypot(ex, ez) < disc.r
}

describe('theme park layout (level 1)', () => {
  it('lines the track with stalls, kept clear of rails and towers', () => {
    expect(layout.stalls.length).toBeGreaterThanOrEqual(40)
    for (const s of layout.stalls) expect(trackNear(s.x, s.z, 38)).toEqual([])
  })

  it('strings lights between poles that stand clear of the track', () => {
    expect(layout.lightWires.length).toBeGreaterThanOrEqual(20)
    expect(layout.bulbs.length / 3).toBeGreaterThanOrEqual(200)
    for (let k = 0; k < layout.bulbs.length; k += 3) {
      const [x, y, z] = layout.bulbs.slice(k, k + 3)
      expect(clearsRider(x, z, y, y, 10)).toBe(true)
    }
  })

  it('hangs bunting across the track above the rider', () => {
    expect(layout.buntingWires.length).toBeGreaterThanOrEqual(5)
    for (const f of layout.flags) expect(clearsRider(f.x, f.z, f.y - FLAG_DROP, f.y)).toBe(true)
    for (const p of [...layout.lightPoles, ...layout.buntingPoles]) expect(trackNear(p.x, p.z, 10)).toEqual([])
  })

  it('builds an entrance arch the rider passes under, its posts at the board ends off the track', () => {
    const arch = layout.arch!
    expect(arch).not.toBeNull()
    expect(clearsRider(arch.x, arch.z, arch.boardY, arch.boardY + ARCH_BOARD_HEIGHT, 40)).toBe(true)
    expect(arch.feet).toHaveLength(2)
    for (const f of arch.feet) {
      const lx = (f.x - arch.x) * Math.cos(arch.yaw) - (f.z - arch.z) * Math.sin(arch.yaw)
      const lz = (f.x - arch.x) * Math.sin(arch.yaw) + (f.z - arch.z) * Math.cos(arch.yaw)
      expect(Math.abs(lx)).toBeCloseTo(ARCH_HALF_SPAN, 6)
      expect(lz).toBeCloseTo(0, 6)
      expect(trackNear(f.x, f.z, 10)).toEqual([])
    }
  })

  it('keeps rides, tents and flag poles off the track', () => {
    for (const r of RIDES) if (!r.scale) expect(trackNear(r.x, r.z, r.radius)).toEqual([])
    for (const t of layout.tents) expect(trackNear(t.x, t.z, 25 * (t.scale ?? 1) + 40)).toEqual([])
    for (const p of layout.flagPoles) expect(trackNear(p.x, p.z, 12)).toEqual([])
  })

  it('stands the big tops in the hillside all round, none of their underside showing (#2466)', () => {
    const tops = layout.tents.filter((t) => t.scale)
    expect(tops).toHaveLength(2)
    for (const t of tops) {
      const wall = 24 * t.scale!
      for (let a = 0; a < 2 * Math.PI; a += 0.2) {
        expect(groundFn(t.x + wall * Math.cos(a), t.z + wall * Math.sin(a))).toBeGreaterThan(t.y - TENT_SINK * t.scale!)
      }
    }
  })

  it('keeps every prop and span out of the tunnel under the midway (#332)', () => {
    const tunnels = table.tunnels ?? []
    expect(tunnels.length).toBeGreaterThan(0)
    const tunnel = getTunnelDims(scale)
    const inTunnel = (i: number) => tunnels.some((t) => i >= t.from && i <= t.to)
    for (const f of footprints()) {
      const hits = trackNear(f.x, f.z, f.r + tunnels[0].reach).filter(inTunnel)
      expect(hits, `${f.kind} at (${f.x.toFixed(0)}, ${f.z.toFixed(0)})`).toEqual([])
    }
    // Bunting crossing over the tunnel hangs above its roof.
    const roof = tunnel.centreUp + tunnel.radius + tunnel.wall
    for (const f of layout.flags) {
      for (const i of trackNear(f.x, f.z, tunnels[0].reach).filter(inTunnel)) expect(f.y - FLAG_DROP).toBeGreaterThan(table.y[i] + roof)
    }
  })

  it('never stands one prop on another', () => {
    const all = footprints()
    const clashes: string[] = []
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]
        const b = all[j]
        if (overlaps(a, b)) clashes.push(`${a.kind} (${a.x.toFixed(0)}, ${a.z.toFixed(0)}) on ${b.kind} (${b.x.toFixed(0)}, ${b.z.toFixed(0)})`)
      }
    }
    expect(clashes).toEqual([])
  })

  describe('the hillsides from 19 to 35 s (#2861)', () => {
    const lots = [...layout.gardens, ...layout.picnics].map((m) => ({ x: m.elements[12], y: m.elements[13], z: m.elements[14], m }))

    it('has a garden, a picnic, a stall or a ride at each side of the rails within a second\'s ride', () => {
      expect(layout.gardens.length).toBeGreaterThan(20)
      expect(layout.picnics.length).toBeGreaterThan(10)
      const SECOND = 130
      for (let from = 2250; from + SECOND < 4300; from += SECOND) {
        for (const side of [1, -1]) {
          const passed = [...lots, ...layout.stalls, ...RIDES].some((l) => {
            for (let d = from; d < from + SECOND; d += 10) {
              const f = trackFrameAt(table, d)
              const lateral = ((l.z - f.z) * f.tx - (l.x - f.x) * f.tz) * side
              const along = (l.x - f.x) * f.tx + (l.z - f.z) * f.tz
              if (lateral > 0 && lateral < 120 && Math.abs(along) < 20) return true
            }
            return false
          })
          expect(passed, `side ${side} from ${from}`).toBe(true)
        }
      }
    })

    it('keeps them in one row beside the rails, so the Blimp fight looks down on no sprinkle of them (#2907)', () => {
      for (const l of lots) expect(trackNear(l.x, l.z, 90).length, `lot (${l.x.toFixed(0)}, ${l.z.toFixed(0)})`).toBeGreaterThan(0)
      for (const a of lots) for (const b of lots) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(30)
    })

    it('lays them on the ground, clear of the rails or well under them', () => {
      for (const l of lots) {
        expect(l.y).toBeCloseTo(groundFn(l.x, l.z), 5)
        expect(l.m.determinant()).toBeGreaterThan(0.5)
        for (const i of trackNear(l.x, l.z, 30)) expect(table.y[i] - l.y).toBeGreaterThan(20)
      }
    })

    // Half sizes as drawn in Decorations.tsx.
    const footed = [
      // The hedge box runs 3 under and 3 over its lot's plane; the blanket lies 1.2 over it.
      ...layout.gardens.map((m) => ({ kind: 'garden', m, halfX: 17, halfZ: 10, under: 3, over: 3 })),
      ...layout.picnics.map((m) => ({ kind: 'picnic', m, halfX: 12, halfZ: 8, under: 1.2, over: 1.2 })),
    ]
    const name = (l: (typeof footed)[number]) => `${l.kind} (${l.m.elements[12].toFixed(0)}, ${l.m.elements[14].toFixed(0)})`

    it('fits each to the ground under its whole footprint, corners and all (#2883)', () => {
      const steps = Array.from({ length: 9 }, (_, i) => i / 4 - 1)
      const misfits: string[] = []
      for (const l of footed) {
        const bends = steps.flatMap((sx) => steps.map((sz) => {
          const p = new Vector3(sx * l.halfX, 0, sz * l.halfZ).applyMatrix4(l.m)
          return groundFn(p.x, p.z) - p.y
        }))
        const lo = Math.min(...bends)
        const hi = Math.max(...bends)
        if (lo < -l.under) misfits.push(`${name(l)} hangs ${(-lo).toFixed(1)} over the ground`)
        if (hi > l.over) misfits.push(`${name(l)} has ground ${hi.toFixed(1)} through it`)
      }
      expect(misfits).toEqual([])
    })

    it('stands none of them on a tent, a pole, a bench, a flower bed or a stall (#2883)', () => {
      const props = [
        ...footprints(),
        ...layout.benches.map((b) => ({ kind: 'bench', x: b.x, z: b.z, r: 7 })),
        ...layout.flowerBeds.map((b) => ({ kind: 'flower bed', x: b.x, z: b.z, r: 7 })),
      ]
      const clashes: string[] = []
      for (const l of footed) {
        const toLot = l.m.clone().invert()
        for (const p of props) {
          const at = new Vector3(p.x, 0, p.z).applyMatrix4(toLot)
          const off = Math.hypot(Math.max(0, Math.abs(at.x) - l.halfX), Math.max(0, Math.abs(at.z) - l.halfZ))
          if (off < p.r) clashes.push(`${name(l)} on ${p.kind} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`)
        }
      }
      expect(clashes).toEqual([])
    })
  })

  it('lays the lanes and the lake flat on the ground, well under the rails and clear of every prop (#2907)', () => {
    const wrong: string[] = []
    for (const [what, rows] of [...LANES.map((lane, i) => [`lane ${i}`, lane] as const), ['lake', LAKE] as const]) {
      if (rows.some((r, i) => i > 0 && r.x < rows[i - 1].x - 1e-6)) wrong.push(`${what} doubles back: it faces down`)
      for (const r of rows) {
        const half = r.half ?? PATH_HALF_WIDTH
        for (let z = r.z - half; z <= r.z + half; z += 3) {
          const at = `${what} at (${r.x.toFixed(0)}, ${z.toFixed(0)})`
          const over = r.y - groundFn(r.x, z)
          if (over < 0.3 || over > 7) wrong.push(`${at} is ${over.toFixed(1)} over the ground`)
          if (trackNear(r.x, z, 14).some((i) => table.y[i] < r.y + 30)) wrong.push(`${at} is under low rails`)
          for (const b of footprints()) if (Math.hypot(b.x - r.x, b.z - z) < Math.min(b.r, 9)) wrong.push(`${at} runs under a ${b.kind}`)
        }
      }
    }
    expect(wrong).toEqual([])
  })

  it('lays a mostly open path between the rides', () => {
    const open = layout.path.filter((r) => r.open).length
    expect(open / layout.path.length).toBeGreaterThan(0.5)
  })

  it('walks promenades along the low track, crowded and lined with flower beds, all clear of the rails (#1192)', () => {
    const open = promenades.flatMap((rows) => rows.filter((r) => r.open))
    // Both sides of the midway at least: a promenade is a run of 6+ rows, 8 apart.
    expect(open.length).toBeGreaterThan(100)
    let onTrack = 0
    for (const r of open) if (trackNear(r.x, r.z, PATH_HALF_WIDTH + 4).length) onTrack++
    for (const v of layout.visitors) if (trackNear(v.x, v.z, 6).length) onTrack++
    for (const b of layout.flowerBeds) if (trackNear(b.x, b.z, 8).length) onTrack++
    expect(onTrack).toBe(0)
    expect(layout.visitors.length).toBeGreaterThan(200)
    expect(layout.flowerBeds.length).toBeGreaterThan(50)
  })

  it('lays promenades, their visitors and beds on the ground, clear of the poles (#1192)', () => {
    // A slab rests at most PATH_LIFT (2.5) + the slope it may span (2) over the ground; a visitor
    // stands 1 into it and may stray a few units off the row's samples.
    let floating = 0
    for (const rows of promenades) for (const r of rows) if (r.open && Math.abs(r.y - groundFn(r.x, r.z)) > 5) floating++
    for (const v of layout.visitors) if (Math.abs(v.y - groundFn(v.x, v.z)) > 5) floating++
    for (const b of layout.flowerBeds) if (Math.abs(b.y - groundFn(b.x, b.z)) > 1) floating++
    expect(floating).toBe(0)
    const poles = [...layout.lightPoles, ...layout.buntingPoles]
    let crowded = 0
    for (const v of [...layout.visitors, ...layout.flowerBeds]) {
      if (poles.some((p) => Math.hypot(p.x - v.x, p.z - v.z) < 3)) crowded++
    }
    expect(crowded).toBe(0)
  })

  it('turns the visitors at the rails to the ride, as at least three figures (#2998)', () => {
    const watching = layout.visitors.filter((v) => v.figure !== undefined)
    const figures = buildRailFolk()
    for (let k = 0; k < figures.length; k++) expect(watching.filter((v) => v.figure === k).length).toBeGreaterThan(watching.length / 5)
    const queued = layout.visitors.filter((v) => trackNear(v.x, v.z, 15).some((i) => Math.abs(table.y[i] - v.y) < 30))
    expect(queued.filter((v) => v.figure === undefined)).toEqual([])
    // Something of the track lies ahead of each one's face.
    const away = watching.filter((v) => !trackNear(v.x, v.z, 60).some((i) => {
      const dx = table.x[i] - v.x
      const dz = table.z[i] - v.z
      return (dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw)) / Math.hypot(dx, dz) > 0.95
    }))
    expect(away).toEqual([])
    // The scene's triangle budget has room for this many over the far figure's 16.
    const triangles = figures.map(({ body, head }) => (body.attributes.position.count + head.attributes.position.count) / 3)
    expect(watching.reduce((sum, v) => sum + triangles[v.figure!] - 16, 0)).toBeLessThan(21500)
  })

  it('queues riders in railed lanes either side of the station, on the ground and clear of the rails (#1206)', () => {
    const start = { x: table.x[0], z: table.z[0] }
    expect(layout.queueRails.length).toBeGreaterThan(50)
    const queued = layout.visitors.filter((v) => Math.hypot(v.x - start.x, v.z - start.z) < 160 && trackNear(v.x, v.z, 15).length)
    expect(queued.length).toBeGreaterThan(50)
    let wrong = 0
    for (const p of [...layout.queueRails, ...queued]) {
      if (Math.hypot(p.x - start.x, p.z - start.z) > 160) wrong++
      if (trackNear(p.x, p.z, 5).length) wrong++
      if (Math.abs(p.y - groundFn(p.x, p.z)) > 1) wrong++
    }
    for (const b of layout.flowerBeds) if (layout.queueRails.some((r) => Math.hypot(r.x - b.x, r.z - b.z) < 6)) wrong++
    expect(wrong).toBe(0)
  })

  it('lines the promenades with benches and lamp posts on the ground, clear of the track, poles and queue (#1278)', () => {
    expect(layout.benches.length).toBeGreaterThan(30)
    const poles = [...layout.lightPoles, ...layout.buntingPoles]
    let wrong = 0
    for (const b of layout.benches) {
      if (trackNear(b.x, b.z, 8).length) wrong++
      if (Math.abs(b.y - groundFn(b.x, b.z)) > 1) wrong++
      if (poles.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 7)) wrong++
      if (layout.queueRails.some((r) => Math.hypot(r.x - b.x, r.z - b.z) < 8)) wrong++
    }
    expect(wrong).toBe(0)
  })

  it('stands the swing ride and the teacups off the path that loops through the big rides (#1206, #1314)', () => {
    for (const r of RIDES.filter((ride) => !PATH_RIDES.includes(ride))) {
      const open = layout.path.filter((p) => p.open && Math.hypot(p.x - r.x, p.z - r.z) < r.radius + PATH_HALF_WIDTH)
      expect(open, r.kind).toEqual([])
    }
  })

  it('is deterministic', () => {
    const again = planThemePark(table, heightFn, groundFn)
    expect(again.stalls).toEqual(layout.stalls)
    expect(again.bulbs).toEqual(layout.bulbs)
  })
})
