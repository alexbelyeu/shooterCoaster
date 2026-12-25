import { Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { getThemeParkLayout } from './layout'
import { CANOPY_HOLE, CANOPY_RADIUS, CANOPY_Y, DROP_TOWER, dropCarY } from './liftRides'
import { buildCanopy, buildCar } from './LiftRides'
import { LIFT_RIDES, PATH_HALF_WIDTH, STALL_DEPTH, STALL_WIDTH } from './parkSpec'
import { rollPath, RUNAWAY_WHEEL } from './runawayWheel'

const { track } = shippedLevel('level1')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const eye = getTrackDimensions(track).eyeHeight
const heightFn = createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t)))
const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize('themePark'))
const layout = getThemeParkLayout(table, heightFn, groundFn)
const [carousel, tower] = LIFT_RIDES

const profile = rideProfile(table, rideModel(track, table), 60)
const ride = Array.from({ length: 1200 }, (_, i) => {
  const s = i / 20
  return { s, p: curve.getPointAt(riddenAt(profile, s) / table.length).clone() }
})

/** Every point a turning mesh sweeps, as distance from its axis and height, with points along each edge. */
function swept(geometry: BufferGeometry): { r: number; y: number }[] {
  const at = geometry.getAttribute('position')
  const corner = (i: number) => new Vector3().fromBufferAttribute(at, i)
  const out: { r: number; y: number }[] = []
  for (let i = 0; i < at.count; i++) {
    const a = corner(i)
    const b = corner(i - (i % 3) + ((i + 1) % 3))
    for (let k = 0; k < 4; k++) {
      const p = a.clone().lerp(b, k / 4)
      out.push({ r: Math.hypot(p.x, p.z), y: p.y })
    }
  }
  return out
}

describe('the rides the first climb passes (#2567)', () => {
  it('lets the car out through the middle of the turning canopy, clear of it and its horses, at about 8 s', () => {
    const ground = groundFn(carousel.x, carousel.z)
    const canopy = swept(buildCanopy())
    let nearest = Infinity
    for (const { p } of ride) {
      const d = Math.hypot(p.x - carousel.x, p.z - carousel.z)
      if (d > 160) continue
      // The car from its spine to over the rider's head.
      for (const up of [-3, 0, eye, 2 * eye]) for (const c of canopy) nearest = Math.min(nearest, Math.hypot(c.r - d, c.y + ground - p.y - up))
    }
    expect(nearest).toBeGreaterThan(3)
    const through = ride.find(({ p }) => p.y + eye > ground + CANOPY_Y)!
    expect(Math.hypot(through.p.x - carousel.x, through.p.z - carousel.z)).toBeLessThan(CANOPY_HOLE)
    expect(through.s).toBeGreaterThan(7)
    expect(through.s).toBeLessThan(9)
  })

  it('drops the tower\'s car past the rider as they come up to it, clear of the rails', () => {
    const reach = Math.max(...swept(buildCar()).map((c) => c.r))
    expect(Math.min(...ride.map(({ p }) => Math.hypot(p.x - tower.x, p.z - tower.z)))).toBeGreaterThan(reach + eye + 4)
    const ground = groundFn(tower.x, tower.z)
    const past = ride.find(({ s, p }) => ground + dropCarY(s) < p.y + eye)!
    expect(past.s).toBeGreaterThan(9)
    expect(tower.x - past.p.x).toBeGreaterThan(30)
    expect(tower.x - past.p.x).toBeLessThan(110)
    expect(dropCarY(0)).toBe(DROP_TOWER.top)
    expect(dropCarY(60)).toBe(DROP_TOWER.bottom)
  })

  it('stands its masts and column clear of the midway, the promenades and the runaway wheel', () => {
    const feet = [-1, 1].map((side) => ({ x: carousel.x, z: carousel.z + side * CANOPY_RADIUS, r: 3 }))
    const path = rollPath()
    for (const f of [...feet, { ...tower, r: tower.radius }]) {
      for (const s of layout.stalls) expect(Math.hypot(s.x - f.x, s.z - f.z)).toBeGreaterThan(Math.hypot(STALL_WIDTH, STALL_DEPTH) / 2 + f.r)
      for (const p of [...layout.lightPoles, ...layout.buntingPoles, ...layout.visitors]) expect(Math.hypot(p.x - f.x, p.z - f.z)).toBeGreaterThan(f.r + 1)
      for (const p of layout.walks.flat()) expect(Math.hypot(p.x - f.x, p.z - f.z)).toBeGreaterThan(PATH_HALF_WIDTH + f.r)
      for (const [i, x] of path.x.entries()) expect(Math.hypot(x - f.x, path.z[i] - f.z)).toBeGreaterThan(RUNAWAY_WHEEL.radius + f.r)
    }
  })
})
