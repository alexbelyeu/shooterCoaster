import { describe, expect, it } from 'vitest'
import { DUNE_SLIP_SOUND } from '@/audio/sfxDesign'
import { shippedLevels } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { withDarkSections, withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createRng } from '@/utils/rng'
import { createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { BIOMES, biomeHeightFunction } from '../../biomeRegistry'
import { buildTrackIndex, trackFrameAt } from '../../shared/trackClearance'
import { DUNE_SLIP, RUN, duneRise, placeOnSlip, slideHalfWidth, slipSite, slipSlots, slipToWorld } from './duneSlip'
import { SLIP_PACK, buries, slideBuries, slideFront, slipOpen } from './duneSlip.hot'

const SLIP_LEVELS = shippedLevels().filter((l) => l.enemies.some((w) => w.slip))
const level = SLIP_LEVELS.find((l) => l.id === 'level2')!
const curve = createTrackCurve(level.track)
// The table the scene rides (`LevelScene`).
const table = withDarkSections(withTunnels(buildArcTable(curve), level.track.tunnels, getTrackDimensions(level.track).trackScale), level.track.darkSections)
const heightFn = biomeHeightFunction(level.biome, sampleTrackPath((t) => curve.getPointAt(t)))
const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize(level.biome))
const speeds = rideModel(level.track, table)
const wave = level.enemies.find((w) => w.slip)!
const site = slipSite(table, speeds, wave.spawnDelay!, groundFn)

/** The dune's and the slide's footprint, sampled in its frame. */
function footprint(): { x: number; z: number }[] {
  const points: { x: number; z: number }[] = []
  for (let u = -DUNE_SLIP.back; u <= RUN; u += 10) {
    const half = u <= DUNE_SLIP.face ? DUNE_SLIP.halfWidth : slideHalfWidth(u)
    for (let k = -1; k <= 1; k += 0.1) points.push(slipToWorld(site, u, k * half))
  }
  return points
}

it('comes on level 2 alone, once, as a scorpion pack with no formation or wakes, on the esses (26–29 s)', () => {
  expect(SLIP_LEVELS.map((l) => l.id)).toEqual(['level2'])
  const waves = level.enemies.filter((w) => w.slip)
  expect(waves).toHaveLength(1)
  expect([wave.type, wave.formation, wave.wakes ?? 0, !!wave.darkFloor, !!wave.perch]).toEqual(['scorpion', undefined, 0, false, false])
  expect(wave.spawnDelay).toBeGreaterThanOrEqual(25.5)
  expect(wave.spawnDelay).toBeLessThanOrEqual(29)
})

describe("level 2's dune slip (#1364)", () => {
  it('stands, slide and fan, clear of the rails and of every landmark', () => {
    const index = buildTrackIndex(table)
    const keepOff = BIOMES.desert.keepOff?.(groundFn, table) ?? []
    const points = footprint()
    expect(points.filter((p) => index.near(p.x, p.z, 120))).toEqual([])
    for (const k of keepOff) expect(points.filter((p) => Math.hypot(p.x - k.x, p.z - k.z) < k.r), `${k.x},${k.z}`).toEqual([])
  })

  it('stands taller than the terrain round it, its face turned to the ride', () => {
    expect(duneRise(0, 0)).toBe(DUNE_SLIP.height)
    expect(duneRise(DUNE_SLIP.face / 2, 0)).toBeLessThan(DUNE_SLIP.height)
    expect(duneRise(DUNE_SLIP.face, 0)).toBe(0)
    expect(duneRise(0, DUNE_SLIP.halfWidth)).toBe(0)
    const look = site.at + DUNE_SLIP.lookS
    const rider = trackFrameAt(table, riddenBetween(rideProfile(table, speeds, look), 0, look))
    const toRider = Math.hypot(rider.x - site.x, rider.z - site.z)
    expect(((rider.x - site.x) * site.fx + (rider.z - site.z) * site.fz) / toRider).toBeCloseTo(1, 6)
  })

  it("puts the crack and the pack in the rider's view on the esses while the crack can be shot", () => {
    const profile = rideProfile(table, speeds, site.at + DUNE_SLIP.openS)
    const lip = slipToWorld(site, DUNE_SLIP.lip, 0)
    const pack = slipToWorld(site, DUNE_SLIP.face + 0.4 * DUNE_SLIP.runout, 0)
    const inView = (rider: { x: number; z: number; tx: number; tz: number }, p: { x: number; z: number }) => {
      const d = Math.hypot(p.x - rider.x, p.z - rider.z)
      return d < 1300 && ((p.x - rider.x) * rider.tx + (p.z - rider.z) * rider.tz) / d > Math.cos(0.85)
    }
    let seen = 0
    for (let s = site.at; s < site.at + DUNE_SLIP.openS; s += 0.1) {
      const rider = trackFrameAt(table, riddenBetween(profile, 0, s))
      if (inView(rider, lip) && inView(rider, pack)) seen += 0.1
    }
    expect(seen).toBeGreaterThanOrEqual(1)
  })

  it('places the pack on the run-out, where the slide reaches every one of them', () => {
    const placed = placeOnSlip(site, slipSlots(wave.count, createRng(7)), groundFn)
    expect(placed).toHaveLength(wave.count)
    for (const p of placed) {
      expect(buries(site, RUN, p.x, p.y + 5, p.z, p.y)).toBe(true)
      for (const [dx, dz] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) expect(buries(site, RUN, p.x + dx, p.y + 5, p.z + dz, p.y)).toBe(true)
      expect(buries(site, DUNE_SLIP.face, p.x, p.y + 5, p.z, p.y)).toBe(false)
    }
  })
})

describe('the slide (duneSlip.hot.ts)', () => {
  it('times its sound (#1554) to the slide: the crack, then the pour for the run', () => {
    expect(DUNE_SLIP_SOUND).toEqual({ breakS: DUNE_SLIP.breakS, runS: DUNE_SLIP.runS })
  })

  it('starts as the cornice breaks away and runs crest to fan end, never back', () => {
    expect(slideFront(-1)).toBe(-1)
    expect(slideFront(DUNE_SLIP.breakS / 2)).toBe(-1)
    expect(slideFront(DUNE_SLIP.breakS)).toBe(0)
    expect(slideFront(DUNE_SLIP.breakS + DUNE_SLIP.runS)).toBe(RUN)
    let last = -1
    for (let age = 0; age < 3; age += 0.05) {
      const front = slideFront(age)
      expect(front).toBeGreaterThanOrEqual(last)
      last = front
    }
  })

  it("buries a walker under it, not one beside it, ahead of the front, behind the crest or flying over it", () => {
    const at = (u: number, v: number) => slipToWorld(site, u, v)
    const u = DUNE_SLIP.face + 100
    const ground = 0
    const on = at(u, 0)
    expect(buries(site, RUN, on.x, 5, on.z, ground)).toBe(true)
    expect(buries(site, u - 1, on.x, 5, on.z, ground)).toBe(false)
    expect(buries(site, -1, on.x, 5, on.z, ground)).toBe(false)
    expect(buries(site, RUN, on.x, 400, on.z, ground)).toBe(false)
    const beside = at(u, slideHalfWidth(u) + 10)
    expect(buries(site, RUN, beside.x, 5, beside.z, ground)).toBe(false)
    const behind = at(-50, 0)
    expect(buries(site, RUN, behind.x, 5, behind.z, ground)).toBe(false)
  })

  it("buries only the slip pack's members: a boss weak point or another wave's scorpion in the fan is spared (#1553)", () => {
    const on = slipToWorld(site, DUNE_SLIP.face + 100, 0)
    SLIP_PACK.clear()
    SLIP_PACK.add('enemy-7')
    expect(slideBuries(site, RUN, 'enemy-7', on.x, 5, on.z, 0)).toBe(true)
    expect(slideBuries(site, RUN, 'enemy-8', on.x, 5, on.z, 0)).toBe(false)
    expect(slideBuries(site, RUN, 'boss-weakpoint-0', on.x, 5, on.z, 0)).toBe(false)
    SLIP_PACK.clear()
  })

  it('opens the crack from the wave for `openS`', () => {
    expect(slipOpen(site.at - 0.1, site)).toBe(false)
    expect(slipOpen(site.at, site)).toBe(true)
    expect(slipOpen(site.at + DUNE_SLIP.openS, site)).toBe(false)
  })
})
