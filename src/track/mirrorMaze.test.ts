import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createRng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { createTrackCurve } from './curves/createTrackCurve'
import { buildArcTable } from './arcLength'
import { getTrackDimensions } from './trackDimensions'
import { getTunnelDims, withTunnels } from './setPieces'
import { MIRROR, TUBE_BALLOON_SCALE, mirrorPanels, placeInTube, reflectAcross, reflectionInPanel, spawnNumber, tableFrame, tubeSlots, type MirrorPanel } from './mirrorMaze'
import { panelWarp } from './mirrorWarp'

const level = shippedLevel('level1')
const { trackScale } = getTrackDimensions(level.track)
const table = withTunnels(buildArcTable(createTrackCurve(level.track)), level.track.tunnels, trackScale)
const span = table.tunnels![0]
const dims = getTunnelDims(trackScale)
const panels = mirrorPanels(table, span, dims, trackScale)

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const along = (p: MirrorPanel, k: number, side: number, up: number): Vec3 => ({
  x: p.centre.x + p.along.x * k + p.normal.x * side + p.up.x * up,
  y: p.centre.y + p.along.y * k + p.normal.y * side + p.up.y * up,
  z: p.centre.z + p.along.z * k + p.normal.z * side + p.up.z * up,
})
/** Distance from the tube's axis (`centreUp` over the rails) in the track's cross-section at arc `s`. */
function offAxis(p: Vec3, s: number): number {
  const f = tableFrame(table, s)
  const d = sub(p, f.point)
  return Math.hypot(dot(d, f.right), dot(d, f.up) - dims.centreUp)
}

describe('mirrorMaze (#1369)', () => {
  it("reads a spawned enemy's number from its id, as the spawner dealt its colour", () => {
    expect([spawnNumber('enemy-0'), spawnNumber('enemy-37'), spawnNumber('mirror:3x')]).toEqual([0, 37, 0])
  })

  it("level 1's tunnel is the Hall of Mirrors, its panels down both walls inside the tube", () => {
    expect(span.mirror).toBe(true)
    expect(panels.length).toBeGreaterThanOrEqual(40)
    expect(panels.filter((p) => p.side === 1).length).toBe(panels.length / 2)
    let worst = 0
    for (const p of panels) {
      expect(p.halfWidth).toBeGreaterThan(5 * trackScale)
      for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const corner = along(p, u * (p.halfWidth + MIRROR.frame), 0, v * (p.halfHeight + MIRROR.frame))
        worst = Math.max(worst, offAxis(corner, p.s))
      }
      // Its glass faces the rails.
      expect(dot(sub(tableFrame(table, p.s).point, p.centre), p.normal)).toBeGreaterThan(0)
    }
    // Every corner of every frame stands off the wall (z-fighting; the panels stand between the light rings).
    expect(worst).toBeLessThan(dims.radius - 0.25 * trackScale)
  })

  it('mirrors a point across the glass: the same distance behind it, the midpoint on it', () => {
    const p = panels[7]
    const point = along(p, 2, 4, 1)
    const image = reflectAcross(p, point, { x: 0, y: 0, z: 0 })
    expect(dot(sub(image, p.centre), p.normal)).toBeCloseTo(-4, 6)
    const mid = { x: (image.x + point.x) / 2, y: (image.y + point.y) / 2, z: (image.z + point.z) / 2 }
    expect(dot(sub(mid, p.centre), p.normal)).toBeCloseTo(0, 6)
  })

  it('shows a balloon in a panel on the line to its image, in front of the glass, scaled to cover the same angle', () => {
    const out = { x: 0, y: 0, z: 0 }
    for (const p of panels) {
      const eye = along(p, -40, 8, 1)
      const balloon = along(p, 15, 4, 1)
      const k = reflectionInPanel(p, eye, balloon, MIRROR.lift, out)
      expect(k).toBeGreaterThan(0)
      expect(k).toBeLessThan(1)
      expect(dot(sub(out, p.centre), p.normal)).toBeCloseTo(MIRROR.lift, 6)
      const image = reflectAcross(p, balloon, { x: 0, y: 0, z: 0 })
      const toImage = sub(image, eye)
      const toDrawn = sub(out, eye)
      // Same direction from the eye, at `k` of the image's distance.
      expect(Math.hypot(toDrawn.x - k * toImage.x, toDrawn.y - k * toImage.y, toDrawn.z - k * toImage.z)).toBeLessThan(1e-6)
    }
  })

  it('shows none from behind the glass, of a point behind it, or when the line to the image misses the glass', () => {
    const out = { x: 0, y: 0, z: 0 }
    const p = panels[10]
    const eye = along(p, -40, 8, 1)
    expect(reflectionInPanel(p, eye, along(p, 30, -2, 0), MIRROR.lift, out)).toBe(0)
    expect(reflectionInPanel(p, along(p, -40, -3, 0), along(p, 30, 4, 0), MIRROR.lift, out)).toBe(0)
    expect(reflectionInPanel(p, eye, along(p, 400, 4, 0), MIRROR.lift, out)).toBe(0)
    expect(reflectionInPanel(p, eye, along(p, 30, 4, 40), MIRROR.lift, out)).toBe(0)
  })

  it('warps the panels like a funhouse: tall, squat and wavy in turn, each pair the same, within a readable range (#2102)', () => {
    const warps = [0, 1, 2, 3, -1].map(panelWarp)
    expect(warps[0]).toEqual(warps[3])
    expect(warps[4]).toEqual(warps[2])
    expect(warps.some((w) => w.stretch > 1.2) && warps.some((w) => w.stretch < 0.8)).toBe(true)
    for (const w of warps) {
      expect(w.stretch).toBeGreaterThanOrEqual(0.6)
      expect(w.stretch).toBeLessThanOrEqual(1.5)
      expect(w.wobble).toBeLessThan(0.25)
    }
  })

  it("hangs the tube's balloons inside its clearance, from just before its mouth (#3146) to the exit, either side of the rails", () => {
    const radius = 30 * 1.3 * TUBE_BALLOON_SCALE * trackScale
    const string = 72 * TUBE_BALLOON_SCALE * trackScale
    for (const seed of [1, 7, 99]) {
      const slots = tubeSlots(8, createRng(seed))
      const placed = placeInTube(table, 0, trackScale, slots)
      const s: number[] = []
      for (const p of placed) {
        const at = span.fromS + Math.max(0, Math.min(span.toS - span.fromS, nearestS(p)))
        s.push(at)
        // Its body and the end of its string stay inside the tube, clear of the rider's line (the rails' centre).
        expect(offAxis(p, at) + radius).toBeLessThan(dims.radius - dims.ribDepth)
        expect(offAxis({ x: p.x, y: p.y - string, z: p.z }, at)).toBeLessThan(dims.radius)
        const f = tableFrame(table, at)
        expect(Math.abs(dot(sub(p, f.point), f.right))).toBeGreaterThan(3 * trackScale)
      }
      // The first is out on the drop, for the rider's look down it.
      const mouth = tableFrame(table, span.fromS)
      const past = dot(sub(placed[0], mouth.point), mouth.forward)
      expect(past).toBeGreaterThan(-20 * trackScale)
      expect(past).toBeLessThan(-10 * trackScale)
      expect(span.toS - Math.max(...s)).toBeGreaterThan(4 * trackScale)
      expect(span.toS - Math.max(...s)).toBeLessThan(6 * trackScale)
    }
  })
})

/** Arc distance past the tunnel's mouth of the table sample nearest `p`, over the tunnel's samples. */
function nearestS(p: Vec3): number {
  let best = Infinity
  let at = 0
  for (let i = span.from; i <= span.to; i++) {
    const d = (table.x[i] - p.x) ** 2 + (table.y[i] - p.y) ** 2 + (table.z[i] - p.z) ** 2
    if (d < best) {
      best = d
      at = table.s[i] - span.fromS
    }
  }
  return at
}
