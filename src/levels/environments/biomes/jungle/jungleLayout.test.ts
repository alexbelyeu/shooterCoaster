import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { withDarkSections, withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createHeightFunction, onTerraces, sampleTrackPath, type Terrace } from '@/utils/terrainNoise'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { FALLS_SITE, RAVINE, RIDE_EYE, TEMPLE, TEMPLE_SITE, TEMPLE_PASSAGE } from './config'
import {
  besideRails,
  bigLeaves,
  COLONNADE,
  colonnade,
  eyeAt,
  FIREFLIES,
  fireflies,
  fireflyCount,
  godRays,
  headsByTheRide,
  hidesRope,
  mistBanks,
  onTemple,
  OPENING_MIN_DIST,
  PATH_CLEAR,
  PATH_COLUMNS,
  RAVINE_MIST,
  ravineMist,
  SHAFT_LATERAL,
  TRENCH_MIST,
  undergrowth,
  UNDERGROWTH_MIN_DIST,
  VALLEY_MIST,
  VINE_EYE_CLEARANCE,
  vineGates,
} from './jungleLayout'
import { pathDistance } from './foliage'
import { passageLinerGeometry, templeTorches, tierHalfWidth, torchLight } from './templeGeometry'

const curve = createTrackCurve(shippedLevel('level8').track)
const table = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))

describe('onTerraces', () => {
  const terrace: Terrace = { x: 100, z: -50, y: 40, radius: 200, falloff: 100 }

  it('is flat at the terrace height inside its radius', () => {
    for (const [dx, dz] of [[0, 0], [150, 0], [0, -199], [-120, 120]]) {
      expect(onTerraces([terrace], terrace.x + dx, terrace.z + dz, 300)).toBe(40)
    }
  })

  it('leaves the ground alone past radius + falloff', () => {
    expect(onTerraces([terrace], terrace.x + 301, terrace.z, 300)).toBe(300)
  })

  it('eases continuously across the falloff, between the terrace and the noise', () => {
    let prev = onTerraces([terrace], terrace.x + terrace.radius, terrace.z, 300)
    let maxStep = 0
    for (let d = terrace.radius + 1; d <= terrace.radius + terrace.falloff; d++) {
      const h = onTerraces([terrace], terrace.x + d, terrace.z, 300)
      maxStep = Math.max(maxStep, Math.abs(h - prev))
      if (h < 40 || h > 300) maxStep = Infinity
      prev = h
    }
    // smoothstep's steepest slope is 1.5 per falloff: 260 m of rise over 100 m, at most ~4 m a metre
    expect(maxStep).toBeLessThan(4)
  })
})

describe('mistBanks', () => {
  const banks = mistBanks(table, groundFn)
  const ravine = ravineMist(table, buildTrackIndex(table), groundFn)

  it('is seeded: the same mist every visit', () => {
    expect(mistBanks(table, groundFn)).toEqual(banks)
  })

  it('keeps every valley bank off the rails, so it never veils a target', () => {
    // Then eight round the temple and in the waterfall's spray, placed by hand, the ravine's, and last the trench's
    expect(banks.length).toBe(VALLEY_MIST.count + 8 + ravine.length + TRENCH_MIST.count)
    expect(closestToRails(banks.slice(0, VALLEY_MIST.count))).toBeGreaterThan(130)
  })

  it('fills the ravine to under its rims, down its length and clear of the rails the jump crosses on (#1228)', () => {
    expect(ravine.length).toBeGreaterThan(8)
    expect(closestToRails(ravine)).toBeGreaterThan(RAVINE_MIST.clear)
    // Each bank under the rails that cross it, and its top under the rims beside it
    expect(ravine.filter((b) => b.y + b.halfHeight >= railsOverRavine(b))).toEqual([])
    expect(ravine.filter((b) => b.y + b.halfHeight >= rimBeside(b))).toEqual([])
  })

  it('lays the trench mist low along its walls, still off the rails', () => {
    const trench = banks.slice(-TRENCH_MIST.count)
    expect(closestToRails(trench)).toBeGreaterThan(TRENCH_MIST.min - 12)
    expect(Math.max(...trench.map((b) => b.y + b.halfHeight - groundFn(b.x, b.z)))).toBeLessThan(50)
  })
})

/** The lower of the ravine's two rims level with `bank`. */
function rimBeside(bank: { x: number; z: number }): number {
  const [dx, dz] = [RAVINE.bx - RAVINE.ax, RAVINE.bz - RAVINE.az]
  const r = (RAVINE.halfWidth + RAVINE.wall) / Math.hypot(dx, dz)
  return Math.min(groundFn(bank.x - dz * r, bank.z + dx * r), groundFn(bank.x + dz * r, bank.z - dx * r))
}

/** The lowest the rails run over the ravine and its walls within `bank`'s half-width of it. */
function railsOverRavine(bank: { x: number; z: number; halfWidth: number }): number {
  const [dx, dz] = [RAVINE.bx - RAVINE.ax, RAVINE.bz - RAVINE.az]
  let lowest = Infinity
  for (let i = 0; i < table.count; i++) {
    const u = Math.min(1, Math.max(0, ((table.x[i] - RAVINE.ax) * dx + (table.z[i] - RAVINE.az) * dz) / (dx * dx + dz * dz)))
    const off = Math.hypot(table.x[i] - RAVINE.ax - u * dx, table.z[i] - RAVINE.az - u * dz)
    const near = Math.hypot(table.x[i] - bank.x, table.z[i] - bank.z) < bank.halfWidth
    if (near && off < RAVINE.halfWidth + RAVINE.wall) lowest = Math.min(lowest, table.y[i])
  }
  return lowest
}

/** The nearest any of `points` comes to the centreline, in plan. */
function closestToRails(points: readonly { x: number; z: number }[]): number {
  let closest = Infinity
  for (const p of points) {
    for (let i = 0; i < table.count; i++) closest = Math.min(closest, Math.hypot(table.x[i] - p.x, table.z[i] - p.z))
  }
  return closest
}

describe('the undergrowth', () => {
  const u = undergrowth(table, groundFn)

  it('fills the trench walls and keeps off the rails', () => {
    expect(u.ferns.length).toBeGreaterThan(1150)
    // The colonnade's stretch has big leaves in place of its small ones (#2857)
    expect(u.shrubs.length + bigLeaves(table, groundFn).length).toBeGreaterThan(380)
    expect(u.rocks.length).toBeGreaterThan(60)
    expect(u.giants.length).toBeGreaterThan(30)
    // The first 800 are the valleys'; the opening's, nearer, come after. The scatter checks every other arc sample: a hair inside between two
    expect(closestToRails([...u.ferns.slice(0, 800), ...u.shrubs])).toBeGreaterThan(UNDERGROWTH_MIN_DIST - 1)
  })

  it('closes in on the car from GO, in three heights, off the rails (#2771)', () => {
    expect(closestToRails([...u.ferns.slice(1150), ...u.saplings])).toBeGreaterThan(OPENING_MIN_DIST - 1)
    for (let s = 0; s < table.length * 0.05; s += 60) {
      const { x, z } = besideRails(table, s, 0)
      const by = (plants: { x: number; z: number }[], reach: number) => plants.filter((p) => Math.hypot(p.x - x, p.z - z) < reach).length
      expect(by(u.ferns, 40), `ferns at ${s}`).toBeGreaterThan(8)
      expect(by(u.shrubs, 70), `clumps at ${s}`).toBeGreaterThan(0)
      expect(by(u.saplings, 60), `saplings at ${s}`).toBeGreaterThan(0)
    }
  })
})

it("clears the one giant that hides the rope bridge's east rope, where the level lays them: round its dark passage, on the ground as drawn (#3348)", () => {
  const { track } = shippedLevel('level8')
  const laid = withDarkSections(withTunnels(table, track.tunnels, getTrackDimensions(track).trackScale), track.darkSections)
  const drawn = drawnTerrain('jungle', groundFn, sampleTrackPath((t) => curve.getPointAt(t))).surface
  expect(undergrowth(laid, drawn).giants.filter(hidesRope)).toHaveLength(1)
})

describe('vine gates', () => {
  const gates = vineGates(table, groundFn)

  it('slings vines over the valley stretches', () => {
    expect(gates.length).toBeGreaterThanOrEqual(8)
  })

  it('measures the rider\'s eye at level 8\'s own scalar', () => {
    expect(RIDE_EYE).toBe(getTrackDimensions(shippedLevel('level8').track).eyeHeight)
  })

  it('keeps every vine clear of the rider, on every stretch of the ride', () => {
    const points = gates.flatMap((g) => [...g.ropes.flat(), ...g.strands.flat()])
    let closest = Infinity
    for (let i = 0; i < table.count; i++) {
      const eye = eyeAt(table, i)
      for (const p of points) closest = Math.min(closest, Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z))
    }
    expect(closest).toBeGreaterThan(VINE_EYE_CLEARANCE)
  })

  it('stands the giants off the rails, their vines reaching from one to the other', () => {
    expect(closestToRails(gates.flatMap((g) => g.giants))).toBeGreaterThan(26)
    for (const g of gates) {
      for (const rope of g.ropes) {
        const ends = [rope[0], rope[rope.length - 1]]
        const reach = ends.map((e) => Math.min(...g.giants.map((t) => Math.hypot(t.x - e.x, t.z - e.z))))
        expect(Math.max(...reach)).toBeLessThan(8)
        // Under each giant's crown
        for (const e of ends) expect(Math.min(...g.giants.map((t) => t.y + t.scale - e.y))).toBeGreaterThan(10)
      }
    }
  })
})

describe('the temple (#1238)', () => {
  it('has no scenery in its stone or its dark passage', () => {
    const u = undergrowth(table, groundFn)
    const props = [
      ...u.ferns, ...u.shrubs, ...u.rocks, ...u.giants,
      ...vineGates(table, groundFn).flatMap((g) => g.giants),
      ...headsByTheRide(table, groundFn),
    ]
    expect(props.filter((p) => onTemple(p.x, p.z, 0))).toEqual([])
    // The rails do run through it: the passage
    expect(Array.from({ length: table.count }, (_, i) => i).some((i) => onTemple(table.x[i], table.z[i], 0))).toBe(true)
  })
})

describe('the path to the temple (#2771)', () => {
  it('runs beside the opening rails and on to the temple', () => {
    for (let s = 0; s < table.length * 0.06; s += 30) {
      const { x, z } = besideRails(table, s, 0)
      expect(pathDistance(x, z), `at ${s}`).toBeGreaterThan(5)
      expect(pathDistance(x, z), `at ${s}`).toBeLessThan(40)
    }
    expect(pathDistance(TEMPLE_SITE.x, TEMPLE_SITE.z)).toBeLessThan(5)
  })

  it('is clear of plants, its columns at its edges and off the rails', () => {
    expect(Math.min(...undergrowth(table, groundFn).saplings.map((p) => pathDistance(p.x, p.z)))).toBeGreaterThanOrEqual(PATH_CLEAR)
    for (const [x, z] of PATH_COLUMNS) {
      expect(pathDistance(x, z)).toBeGreaterThan(8)
      expect(closestToRails([{ x, z }])).toBeGreaterThan(OPENING_MIN_DIST - 1)
    }
  })
})

describe('statue heads', () => {
  it('stand in view of the rails, never on them', () => {
    const heads = headsByTheRide(table, groundFn)
    expect(heads.length).toBeGreaterThanOrEqual(8)
    expect(closestToRails(heads)).toBeGreaterThan(44)
    expect(Math.max(...heads.map((p) => closestToRails([p])))).toBeLessThan(121)
  })
})

describe('the colonnade out of the helix (#2857)', () => {
  const columns = colonnade(table, groundFn)
  const index = buildTrackIndex(table)

  it('stands on both sides all along 36 to 41 s, clear of every rail', () => {
    const level = shippedLevel('level8')
    const profile = rideProfile(table, rideModel(level.track, table), 42)
    expect(COLONNADE.from).toBeLessThan(profile[36 * PROFILE_RATE])
    expect(COLONNADE.to).toBeGreaterThan(profile[41 * PROFILE_RATE])
    for (const p of columns) expect(index.near(p.x, p.z, p.scale * 1.6)).toBe(false)
    for (let s = COLONNADE.from + 100; s < COLONNADE.to - 100; s += 100) {
      for (const side of [-1, 1]) {
        const by = besideRails(table, s, side * 70)
        expect(columns.some((p) => Math.hypot(p.x - by.x, p.z - by.z) < 150), `${s} ${side}`).toBe(true)
      }
    }
  })

  it('reaches up to the car, its foot in the ground', () => {
    for (const p of columns) expect(p.y).toBeLessThan(groundFn(p.x, p.z))
    expect(columns.filter((p) => index.near(p.x, p.z, 70, (i) => Math.abs(p.y + p.height * 4 - table.y[i]) < 50)).length).toBeGreaterThan(10)
  })

  it('has big leaves between, off the rails', () => {
    const leaves = bigLeaves(table, groundFn)
    expect(leaves.length).toBeGreaterThan(150)
    for (const p of leaves) expect(index.near(p.x, p.z, UNDERGROWTH_MIN_DIST)).toBe(false)
  })
})

describe('god rays', () => {
  it('stands every shaft in a clearing beside the ride', () => {
    const shafts = godRays(table, groundFn)
    expect(shafts.length).toBe(18)
    expect(closestToRails(shafts)).toBeGreaterThan(SHAFT_LATERAL.min - 12)
  })
})

// The first drop (`jungleTrack.ts`, #1009) is the shot the level is built round: the temple dead ahead and the waterfall
// in view, from the crest to the valley floor.
describe('the drop frames the temple', () => {
  function bearing(i: number, x: number, z: number): number {
    const j = Math.min(table.count - 1, i + 3)
    const fx = table.x[j] - table.x[i]
    const fz = table.z[j] - table.z[i]
    const dx = x - table.x[i]
    const dz = z - table.z[i]
    return (Math.acos((fx * dx + fz * dz) / Math.hypot(fx, fz) / Math.hypot(dx, dz)) * 180) / Math.PI
  }

  it('has the temple dead ahead and the waterfall in view from the crest to the valley floor', () => {
    let temple = 0
    let falls = 0
    let crest = 0
    for (let i = 0; table.s[i] < table.length / 3; i++) if (table.y[i] > table.y[crest]) crest = i
    let floor = crest
    while (table.y[floor + 1] < table.y[floor]) floor++
    expect(table.y[crest] - table.y[floor]).toBeGreaterThan(250)
    for (let i = crest; i <= floor; i++) {
      temple = Math.max(temple, bearing(i, TEMPLE_SITE.x, TEMPLE_SITE.z))
      falls = Math.max(falls, bearing(i, FALLS_SITE.x, FALLS_SITE.z))
    }
    expect(temple).toBeLessThan(20)
    expect(falls).toBeLessThan(35)
  })
})

describe('the Night Ride (#1296)', () => {
  it('scatters every firefly off the rails, out of the temple and over the ground', () => {
    const flies = fireflies(table, groundFn)
    expect(flies).toHaveLength(FIREFLIES.count)
    const index = buildTrackIndex(table)
    const bad = flies.filter((f) => index.near(f.x, f.z, FIREFLIES.min - 1) || onTemple(f.x, f.z) || f.y < groundFn(f.x, f.z) + 3)
    expect(bad).toEqual([])
  })

  it('thins the fireflies like the particle fields, the thinned set still all along the ride (#1323)', () => {
    expect(fireflyCount(900, false, 1)).toBe(900)
    expect(fireflyCount(900, false, 0.5)).toBe(450)
    expect(fireflyCount(900, true, 1)).toBe(450)
    expect(fireflyCount(900, true, 0.5)).toBe(225)
    const flies = fireflies(table, groundFn)
    const few = flies.slice(0, fireflyCount(flies.length, true, 0.5))
    const spots = Array.from({ length: 20 }, (_, k) => eyeAt(table, Math.floor(((k + 0.5) / 20) * table.count)))
    const lit = (set: typeof flies) => spots.map((eye) => set.some((f) => Math.hypot(f.x - eye.x, f.z - eye.z) < FIREFLIES.max + 40))
    expect(lit(few)).toEqual(lit(flies))
    expect(lit(flies).filter(Boolean).length).toBeGreaterThanOrEqual(18)
  })

  it('stands a torch on every ledge of the temple, inside its footprint', () => {
    const torches = templeTorches()
    const ledges = new Set(torches.map(([, y]) => y))
    expect(ledges.size).toBeGreaterThanOrEqual(TEMPLE.tiers)
    expect(torches.every(([x, , z]) => Math.abs(x) <= tierHalfWidth(0) && Math.abs(z) <= tierHalfWidth(0))).toBe(true)
  })
})

describe('the passage is a lit shrine (#2124)', () => {
  const { halfWidth, height } = TEMPLE_PASSAGE
  // A pair of torches across the passage, 110 apart, as `TemplePassage` hangs them (30 up, 10 off each wall).
  const spacing = 110
  const torches = [-1, 0, 1].flatMap((k) => [-1, 1].flatMap((side) => [k * spacing, 30, side * (halfWidth - 10)]))
  const [x0, y0, z0] = torches
  const wall = Math.sign(z0) * (halfWidth - 1)

  it('lights the wall round each torch and leaves it dark between them', () => {
    const lit = torchLight(x0, y0, wall, torches)
    const between = torchLight(x0 + spacing / 2, y0, wall, torches)
    expect(lit).toBeGreaterThan(0.6)
    expect(lit).toBeGreaterThan(4 * between)
  })

  it('lays its masonry inside the passage, the wall near a torch brighter than between', () => {
    const g = passageLinerGeometry(torches)
    const p = g.getAttribute('position')
    const c = g.getAttribute('color')
    let near = 0
    let far = Infinity
    for (let i = 0; i < p.count; i++) {
      expect(Math.abs(p.getZ(i))).toBeLessThan(halfWidth)
      expect(p.getY(i)).toBeGreaterThanOrEqual(0)
      expect(p.getY(i)).toBeLessThanOrEqual(height)
      expect(Math.abs(p.getX(i))).toBeLessThanOrEqual(tierHalfWidth(0))
      const d = Math.hypot(p.getX(i) - x0, p.getY(i) - y0, p.getZ(i) - z0)
      if (d < 16) near = Math.max(near, c.getX(i))
      // Between two torches on the walls (the floor has its own even light)
      const onWall = Math.abs(Math.abs(p.getZ(i)) - (halfWidth - 1)) < 1e-3
      if (onWall && Math.abs(p.getX(i) - x0 - spacing / 2) < 6) far = Math.min(far, c.getX(i))
    }
    expect(near).toBeGreaterThan(4 * far)
    g.dispose()
  })
})
