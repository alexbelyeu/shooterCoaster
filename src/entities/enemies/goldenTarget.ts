/**
 * Every world's hidden golden target (#1304), pure: where it stands (`LevelRide.goldenTarget`) and its bullseye's shape.
 * `GoldenTarget.tsx` draws it; hitting it wins the world's Hidden Gold medal (`levels/medals.ts`).
 */
import type { ArcTable } from '@/track/arcLength'
import { riddenAt } from '@/track/ridePhysics.hot'
import { trackFrameAt } from '@/levels/environments/shared/trackClearance'
import type { GoldenTargetSpot } from '@/types/level'
import type { Vec3 } from '@/utils/vec3'

export const GOLDEN_TARGET_ID = 'golden-target'
/** The bullseye's outer radius, world units: a little smaller than a golden balloon. */
export const GOLDEN_TARGET_RADIUS = 20
/** Its hit radius: the whole face and a little more, as an enemy's is. */
export const GOLDEN_TARGET_HIT_RADIUS = 26
/** The glint's star behind the face, its points' reach. */
const GLINT_RADIUS = 34

/** The face's rings from the rim in (outer radius, colour), then the glint's colour. */
export const BULLSEYE_RINGS: readonly { outer: number; color: string }[] = [
  { outer: 20, color: '#fff4c0' },
  { outer: 18.5, color: '#ffc21a' },
  { outer: 14, color: '#c8102e' },
  { outer: 10, color: '#ffc21a' },
  { outer: 6, color: '#c8102e' },
  { outer: 3, color: '#ffe680' },
]
export const GLINT_COLOR = '#fff4c0'

/** Where the target stands: `spot.side` right of the rails (horizontally) where the ride is `spot.at` s into the run, `spot.up` above. */
export function goldenTargetPosition<T extends Vec3>(table: ArcTable, profile: Float64Array, spot: GoldenTargetSpot, out: T): T {
  const len = table.length
  const f = trackFrameAt(table, ((riddenAt(profile, spot.at) % len) + len) % len)
  out.x = f.x - f.tz * spot.side
  out.y = f.y + spot.up
  out.z = f.z + f.tx * spot.side
  return out
}

/**
 * The bullseye as one triangle list facing +z: the rings (`BULLSEYE_RINGS`), and behind them a four-point star whose
 * points stick out past the rim, the glint. `colors` holds each vertex's index into the rings, the glint's past them.
 */
export function bullseyeTriangles(segments = 32): { positions: Float32Array; colors: Uint8Array } {
  const positions: number[] = []
  const colors: number[] = []
  const vertex = (x: number, y: number, z: number, color: number) => {
    positions.push(x, y, z)
    colors.push(color)
  }
  BULLSEYE_RINGS.forEach(({ outer }, ring) => {
    const inner = BULLSEYE_RINGS[ring + 1]?.outer ?? 0
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2
      const b = ((i + 1) / segments) * Math.PI * 2
      vertex(Math.cos(a) * outer, Math.sin(a) * outer, 0, ring)
      vertex(Math.cos(a) * inner, Math.sin(a) * inner, 0, ring)
      vertex(Math.cos(b) * outer, Math.sin(b) * outer, 0, ring)
      if (inner === 0) continue
      vertex(Math.cos(b) * outer, Math.sin(b) * outer, 0, ring)
      vertex(Math.cos(a) * inner, Math.sin(a) * inner, 0, ring)
      vertex(Math.cos(b) * inner, Math.sin(b) * inner, 0, ring)
    }
  })
  const glint = BULLSEYE_RINGS.length
  for (let p = 0; p < 4; p++) {
    const a = (p / 4) * Math.PI * 2
    const side = GOLDEN_TARGET_RADIUS * 0.25
    // A spike from across the centre out to the point, behind the face.
    vertex(Math.cos(a + Math.PI / 2) * side, Math.sin(a + Math.PI / 2) * side, -0.5, glint)
    vertex(Math.cos(a - Math.PI / 2) * side, Math.sin(a - Math.PI / 2) * side, -0.5, glint)
    vertex(Math.cos(a) * GLINT_RADIUS, Math.sin(a) * GLINT_RADIUS, -0.5, glint)
  }
  return { positions: new Float32Array(positions), colors: new Uint8Array(colors) }
}
