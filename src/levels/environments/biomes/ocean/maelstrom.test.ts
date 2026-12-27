import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import {
  FUNNEL, SPIRAL, funnelDepth, funnelSlope, inPull, funnelRadius, funnelY, maelstromOpen, maelstromSite, spiralAt, spiralSeconds, type SpiralPoint,
} from './maelstrom'
import { HOLE_FADE } from '../../shared/waterSurface'
import { KELP_HEIGHT } from './seaDimensions'
import { THROAT, oceanLayout, seaObstacles } from './seaPlacement'
import { rideHeading } from '../../shared/trackClearance'

const level = shippedLevel('level3')
const spec = level.mechanics!.maelstrom!
const curve = createTrackCurve(level.track)
// The table the scene rides (`LevelScene`): the curve's, with its tunnels.
const table = withTunnels(buildArcTable(curve), level.track.tunnels, getTrackDimensions(level.track).trackScale)
const speeds = rideModel(level.track, table)
const site = maelstromSite(table, speeds, spec)
const profile = rideProfile(table, speeds, 70)
/** The tallest branch of `createCoralClusterGeometry`. */
const CORAL_HEIGHT = 16
/** Where the sea starts to bend toward the eye when the funnel is full. */
const REACH = FUNNEL.radius * FUNNEL.reach
const riddenAt = (seconds: number) => riddenBetween(profile, 0, seconds)

describe('the Maelstrom on level 3 (#1378)', () => {
  it('opens as the car rolls through the sea arch and is full by the second lift, then stays open', () => {
    expect(spec.openSeconds).toBeGreaterThanOrEqual(30)
    expect(spec.fullSeconds).toBeLessThanOrEqual(38)
    expect(maelstromOpen(site, riddenAt(spec.openSeconds - 1))).toBe(0)
    expect(funnelRadius(0)).toBe(0)
    let last = 0
    let shrank = 0
    for (let s = spec.openSeconds; s <= 60; s += 0.5) {
      const open = maelstromOpen(site, riddenAt(s))
      shrank = Math.max(shrank, last - open)
      last = open
    }
    expect(shrank).toBe(0)
    expect(maelstromOpen(site, riddenAt(34))).toBeGreaterThan(0.2)
    expect(maelstromOpen(site, riddenAt(spec.fullSeconds))).toBe(1)
    expect(funnelRadius(1)).toBe(FUNNEL.radius)
    expect(funnelRadius(0.5)).toBeLessThan(FUNNEL.radius)
  })

  it('sinks to just above the lagoon floor at its eye, and fills to a shallow whirlpool once the Kraken has risen', () => {
    const groundFn = createTerrainSurface(
      createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t))),
      getTerrainMeshSize('ocean'),
    )
    // Its whole wall shows: the eye stays above the lagoon's floor, which would hide the wall below it.
    expect(funnelY(0, FUNNEL.radius, funnelDepth(1, 0)) - FUNNEL.sink).toBeGreaterThan(groundFn(site.x, site.z) + 2)
    expect(funnelY(REACH, FUNNEL.radius, FUNNEL.depth)).toBe(0)
    expect(funnelY(FUNNEL.radius / 2, FUNNEL.radius, FUNNEL.depth)).toBeGreaterThan(funnelY(FUNNEL.radius / 4, FUNNEL.radius, FUNNEL.depth))
    expect(funnelDepth(1, 1)).toBe(FUNNEL.filled)
    expect(funnelDepth(0, 0)).toBe(0)
    // Clear of the sea stacks and breaching rocks at the eye, where the Kraken rises.
    let nearest = Infinity
    for (const o of seaObstacles(oceanLayout(groundFn, buildArcTable(curve)))) {
      nearest = Math.min(nearest, Math.hypot(o.x - site.x, o.z - site.z) - o.r)
    }
    expect(nearest).toBeGreaterThan(60)
  })

  it('rises from the eye to the open sea, so its lit side faces the eye (the shader normal leans inward)', () => {
    const R = FUNNEL.radius
    const D = FUNNEL.depth
    let worst = 0
    let falls = 0
    for (let r = 1; r < REACH - 1; r += 3) {
      const slope = funnelSlope(r, R, D)
      const numeric = (funnelY(r + 0.01, R, D) - funnelY(r - 0.01, R, D)) / 0.02
      worst = Math.max(worst, Math.abs(slope - numeric))
      falls = Math.min(falls, slope)
    }
    expect(worst).toBeLessThan(1e-3)
    expect(falls).toBe(0)
    expect(funnelSlope(REACH, R, D)).toBe(0)
  })

  it('has no reef poking up through its throat (#2649)', () => {
    expect(THROAT).toMatchObject({ x: spec.x, z: spec.z })
    const groundFn = createTerrainSurface(
      createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t))),
      getTerrainMeshSize('ocean'),
    )
    const { coral, kelp } = oceanLayout(groundFn, buildArcTable(curve))
    let over = -Infinity
    for (const [props, height] of [[coral, CORAL_HEIGHT], [kelp, KELP_HEIGHT]] as const) {
      for (const p of props) {
        const r = Math.hypot(p.x - site.x, p.z - site.z)
        if (r < REACH) over = Math.max(over, p.y + p.scale * height - (funnelY(r, FUNNEL.radius, FUNNEL.depth) - FUNNEL.sink))
      }
    }
    expect(over).toBeLessThan(0)
  })

  it('has no rim: the sea is cut where the funnel is still near its level, and is whole again before its edge (#2649)', () => {
    const hole = FUNNEL.radius * FUNNEL.hole
    expect(funnelY(hole, FUNNEL.radius, FUNNEL.depth)).toBeGreaterThan(-4)
    expect(hole * HOLE_FADE).toBeLessThan(REACH)
    expect(funnelY(hole * HOLE_FADE, FUNNEL.radius, FUNNEL.depth)).toBeGreaterThan(-0.1)
  })

  it('keeps every rail clear of its walls: none passes over the funnel', () => {
    let nearest = Infinity
    for (let i = 0; i < table.count; i++) nearest = Math.min(nearest, Math.hypot(table.x[i] - site.x, table.z[i] - site.z))
    expect(nearest).toBeGreaterThan(FUNNEL.radius + 5)
  })

  it('is in front of the rider from the second lift to the fight run, the Kraken rising out of its eye at the crest', () => {
    let widest = 0
    for (let s = 36; s <= 41; s += 0.5) {
      const i = indexAtT(table, tAtLoopDistance(table, riddenAt(s)))
      const h = rideHeading(table, i)
      const dx = site.x - table.x[i]
      const dz = site.z - table.z[i]
      widest = Math.max(widest, Math.acos((dx * h.x + dz * h.z) / Math.hypot(dx, dz)))
    }
    // Within 40° of the heading: in a 16:9 frame.
    expect(widest).toBeLessThan((40 * Math.PI) / 180)
  })
})

describe('a floater in the Maelstrom', () => {
  const p: SpiralPoint = { r: 0, angle: 0, s: 0 }

  it('spirals in to the eye, anticlockwise, faster as it closes, and is swallowed there', () => {
    const r0 = 3 * FUNNEL.radius
    const T = spiralSeconds(r0)
    expect(T).toBeLessThan(SPIRAL.seconds)
    let r = r0
    let angle = 0
    let stepIn = 0
    let slower = 0
    let outward = -Infinity
    let backward = -Infinity
    for (let k = 1; k <= 20; k++) {
      spiralAt(r0, 0, (k / 20) * T, p)
      outward = Math.max(outward, p.r - r)
      backward = Math.max(backward, angle - p.angle)
      slower = Math.max(slower, stepIn - (r - p.r))
      stepIn = r - p.r
      r = p.r
      angle = p.angle
    }
    expect(outward).toBeLessThan(0)
    expect(backward).toBeLessThan(0)
    expect(slower).toBeLessThanOrEqual(1e-9)
    expect(p.s).toBe(1)
    expect(p.r).toBe(0)
    expect(Number.isFinite(p.angle)).toBe(true)
  })

  it('takes nearer floaters sooner and leaves those past its pull alone', () => {
    expect(spiralSeconds(FUNNEL.radius)).toBeLessThan(spiralSeconds(2 * FUNNEL.radius))
    expect(spiralSeconds(SPIRAL.pull * FUNNEL.radius)).toBe(SPIRAL.seconds)
    expect(spiralSeconds(SPIRAL.pull * FUNNEL.radius + 1)).toBe(Infinity)
  })

  it('pulls from as far as the funnel is open, not its full size', () => {
    const half = funnelRadius(0.1)
    expect(inPull(SPIRAL.pull * half, half)).toBe(true)
    expect(inPull(SPIRAL.pull * half + 1, half)).toBe(false)
    expect(inPull(10, 0)).toBe(false)
    expect(Number.isFinite(spiralSeconds(SPIRAL.pull * FUNNEL.radius))).toBe(true)
  })
})
