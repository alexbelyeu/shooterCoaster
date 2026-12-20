import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import type { ArcTable } from './arcLength'
import { ribCentres, sampleAtOrAfter, type TunnelDims, type TunnelSpan } from './setPieces'

/**
 * The Hall of Mirrors (#1369): level 1's tunnel lined with mirror panels, balloons hanging in the tube. Pure; `MirrorMaze.tsx` draws it.
 * A reflection is no mirror render but a copy of the balloon drawn just in front of the glass on the eye's line to its
 * image, shrunk so that from the eye it covers what the image would.
 */

/** Sizes × `trackScale`. */
export const MIRROR = {
  /** The glass stands this far in from the tube's wall: clear of the light rings (`TunnelDims.ribDepth`). */
  inset: 1.4,
  /** The glass's centre above the rails, and its half height. */
  up: 4.5,
  halfHeight: 3.4,
  /** Open wall between a panel's glass and the light ring either side of it. */
  ringClear: 1,
  /** The painted frame round the glass. */
  frame: 0.5,
  /** A reflection is drawn this far in front of the glass, so the copy never pokes through it. */
  lift: 1.5,
} as const

/** The tube's balloons (`EnemyWave.tunnel`): drawn at this share of a balloon's size × `trackScale`, to fit the tube. */
export const TUBE_BALLOON_SCALE = 0.08

/**
 * Each pair of panels' funhouse warp, round the tube in turn (#2102): `stretch` scales what the glass shows up it (a tall
 * mirror, a squat one, a true one), `wobble` bends it side to side, as a share of the glass's half width.
 */
const WARPS = [
  { stretch: 1.35, wobble: 0.04 },
  { stretch: 0.72, wobble: 0.04 },
  { stretch: 1, wobble: 0.16 },
] as const

/** The warp of the `pair`th pair of panels down the tube (`mirrorPanels` lists them a pair at a time). */
export function panelWarp(pair: number): { stretch: number; wobble: number } {
  return WARPS[((pair % WARPS.length) + WARPS.length) % WARPS.length]
}

/** Where the tube's balloons hang, × `trackScale`: out from the rails' centre, and up from the rails. */
const HANG = { out: [3.2, 4.8], up: [5.5, 7.5] } as const
/** Arc units (× `trackScale`) of the tube kept free at its mouth and its end. */
const HANG_LEAD = 30
const HANG_TAIL = 15

export interface MirrorPanel {
  /** Arc distance of its centre. */
  s: number
  /** +1 on the track's right wall (`trackFrame`'s right), -1 on its left. */
  side: 1 | -1
  centre: Vec3
  /** Unit, out of the glass into the tube. */
  normal: Vec3
  /** Unit, along the track, and up the glass. */
  along: Vec3
  up: Vec3
  halfWidth: number
  halfHeight: number
}

interface Frame {
  point: Vec3
  forward: Vec3
  right: Vec3
  up: Vec3
}

/** The track's frame at arc distance `s` off the table, as `trackGeometry.ts` `trackFrame` builds it (right = up × forward). */
export function tableFrame(table: ArcTable, s: number): Frame {
  const i = Math.min(sampleAtOrAfter(table, s), table.count - 2)
  const a = Math.max(0, i - 1)
  const b = i + 1
  const forward = unit({ x: table.x[b] - table.x[a], y: table.y[b] - table.y[a], z: table.z[b] - table.z[a] })
  const ups = table.ups
  const worldUp = ups ? { x: ups.x[i], y: ups.y[i], z: ups.z[i] } : { x: 0, y: 1, z: 0 }
  const right = unit(cross(worldUp, forward))
  return { point: { x: table.x[i], y: table.y[i], z: table.z[i] }, forward, right, up: cross(forward, right) }
}

/** The panels down both walls of a mirror tunnel: one between each pair of its light rings, a pair at a time. */
export function mirrorPanels(table: ArcTable, span: TunnelSpan, dims: TunnelDims, trackScale: number): MirrorPanel[] {
  const ribs = ribCentres(span, dims)
  const panels: MirrorPanel[] = []
  for (let k = 1; k < ribs.length; k++) {
    const s = (ribs[k - 1] + ribs[k]) / 2
    const halfWidth = (ribs[k] - ribs[k - 1] - dims.ribLength) / 2 - MIRROR.ringClear * trackScale
    const f = tableFrame(table, s)
    for (const side of [-1, 1] as const) {
      const out = side * (dims.radius - MIRROR.inset * trackScale)
      panels.push({
        s,
        side,
        centre: add(f.point, f.right, out, f.up, MIRROR.up * trackScale),
        normal: scale(f.right, -side),
        along: f.forward,
        up: f.up,
        halfWidth,
        halfHeight: MIRROR.halfHeight * trackScale,
      })
    }
  }
  return panels
}

/** `p` mirrored across the panel's plane: where its image stands behind the glass. */
export function reflectAcross(panel: MirrorPanel, p: Vec3, out: Vec3): Vec3 {
  const d = 2 * planeDistance(panel, p)
  out.x = p.x - d * panel.normal.x
  out.y = p.y - d * panel.normal.y
  out.z = p.z - d * panel.normal.z
  return out
}

/**
 * Where `eye` sees `p` in the panel: `out` gets the reflection's drawn point (`MIRROR.lift` in front of the glass, on the
 * line from the eye to the image) and it returns the copy's scale (its share of the way from the eye to the image), or 0
 * when the panel shows none: the eye or the point behind the glass, or the line to the image missing the glass.
 * Per frame: no allocation.
 */
export function reflectionInPanel(panel: MirrorPanel, eye: Vec3, p: Vec3, lift: number, out: Vec3): number {
  const de = planeDistance(panel, eye)
  const dp = planeDistance(panel, p)
  if (de <= lift || dp <= 0) return 0
  const { centre: c, normal: n, along, up } = panel
  // The image (p - 2 dp n) less the eye, and where that line crosses the glass.
  const ix = p.x - 2 * dp * n.x - eye.x
  const iy = p.y - 2 * dp * n.y - eye.y
  const iz = p.z - 2 * dp * n.z - eye.z
  const cross = de / (de + dp)
  const cx = eye.x + cross * ix - c.x
  const cy = eye.y + cross * iy - c.y
  const cz = eye.z + cross * iz - c.z
  if (Math.abs(cx * along.x + cy * along.y + cz * along.z) > panel.halfWidth) return 0
  if (Math.abs(cx * up.x + cy * up.y + cz * up.z) > panel.halfHeight) return 0
  const t = (de - lift) / (de + dp)
  out.x = eye.x + t * ix
  out.y = eye.y + t * iy
  out.z = eye.z + t * iz
  return t
}

/** A spawned enemy's number from its id (`enemy-<n>`, `EnemySpawner`), which deals its colour (`balloonColour`): a reflection wears it. */
export function spawnNumber(id: string): number {
  return Number(id.slice(id.lastIndexOf('-') + 1)) || 0
}

/** A tube balloon's seeded spot: `along` the tube's free stretch, 0..1; `out` signed (its sign the side), and `up`, 0..1 in `HANG`. */
export interface TubeSlot {
  along: number
  out: number
  up: number
}

/** One per even step of the tube (jittered inside it), alternating walls, so the tube has no empty run. */
export function tubeSlots(count: number, rng: Rng): TubeSlot[] {
  return Array.from({ length: count }, (_, i) => ({ along: (i + rng.range(0.3, 0.7)) / count, out: (i % 2 ? 1 : -1) * rng.range(0, 1), up: rng.range(0, 1) }))
}

/**
 * The tube balloons of the tunnel the rider is in or comes to next (the last one once past them all), spread down it from
 * `HANG_LEAD` past its mouth (or past the rider, if further) to `HANG_TAIL` short of its end, either side of the rails
 * between them and the mirrors.
 */
export function placeInTube(table: ArcTable, riderIndex: number, trackScale: number, slots: readonly TubeSlot[]): Vec3[] {
  const spans = table.tunnels ?? []
  if (!spans.length) throw new Error('a tunnel wave needs a tunnel on the track')
  const rider = table.s[riderIndex]
  const span = spans.find((t) => t.toS > rider) ?? spans[spans.length - 1]
  const end = span.toS - HANG_TAIL * trackScale
  const start = Math.min(end, Math.max(span.fromS, rider) + HANG_LEAD * trackScale)
  return slots.map(({ along, out, up }) => {
    const f = tableFrame(table, start + along * (end - start))
    const side = Math.sign(out || 1) * (HANG.out[0] + Math.abs(out) * (HANG.out[1] - HANG.out[0])) * trackScale
    return add(f.point, f.right, side, f.up, (HANG.up[0] + up * (HANG.up[1] - HANG.up[0])) * trackScale)
  })
}

function planeDistance(panel: MirrorPanel, p: Vec3): number {
  const { centre: c, normal: n } = panel
  return (p.x - c.x) * n.x + (p.y - c.y) * n.y + (p.z - c.z) * n.z
}

function add(p: Vec3, a: Vec3, ka: number, b: Vec3, kb: number): Vec3 {
  return { x: p.x + a.x * ka + b.x * kb, y: p.y + a.y * ka + b.y * kb, z: p.z + a.z * ka + b.z * kb }
}

function scale(v: Vec3, k: number): Vec3 {
  return { x: v.x * k, y: v.y * k, z: v.z * k }
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

function unit(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / l, y: v.y / l, z: v.z / l }
}
