import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import { trackFrameAt, type TrackFrame } from '../../shared/trackClearance'
import { smoothstep } from '@/utils/ease'

/** Level 4's ice cave (#866), pure: a faceted vault over the ice dark section, wide enough that the trackside snowmen stand inside it. */
export const ICE_CAVE = {
  /** Half the vault's width at the ground, either side of the track. */
  halfWidth: 340,
  /** The vault's crown over the rails inside the cave. */
  vault: 170,
  /** The mouth's lip over the rails (level 4's eye is ~8 over them); it rises to `vault` over `mouth` units of track. */
  lip: 21,
  mouth: 140,
  /** The ice's thickness (the Thaw's frozen snowmen lie between its shells, #1382), and how far its feet sink into the ground. */
  wall: 30,
  sink: 15,
  /** Units of track between sections, and facets across the arch. */
  step: 30,
  facets: 22,
} as const

const VEIN = new THREE.Color(0.25, 0.62, 1.0)
const ICE = new THREE.Color(0.5, 0.74, 0.92)
const DEEP_ICE = new THREE.Color(0.28, 0.5, 0.78)
const SNOW = new THREE.Color(0.92, 0.95, 1.0)
/** The outer shell's inside, glowing faintly through the clear inner ice behind the frozen snowmen (#1382). */
const BACKLIGHT = new THREE.Color(0.1, 0.26, 0.48)

/** The vault's crown over the rails `u` units into the cave: the lip at the mouth, easing up to the vault. */
export function iceCaveCrown(u: number): number {
  return ICE_CAVE.lip + (ICE_CAVE.vault - ICE_CAVE.lip) * smoothstep(u / ICE_CAVE.mouth)
}

/** The cave's span on the arc table: its dark section's, in arc distance. */
export function iceCaveSpan(table: ArcTable, section: DarkSectionSpec): { fromS: number; toS: number } {
  return { fromS: distanceAtT(table, section.from), toS: distanceAtT(table, section.to) }
}

/** Rings of the vault along its span, `ICE_CAVE.step` apart or a little less: ring `k` of `n` sits `k / n` of the way along. */
export function iceCaveRings(span: { fromS: number; toS: number }): number {
  return Math.max(2, Math.ceil((span.toS - span.fromS) / ICE_CAVE.step))
}

/** A smooth, cheap wobble in [-1, 1] for the ice's facets. */
const wobble = (a: number, b: number) => Math.sin(a * 1.7 + Math.sin(b * 2.3)) * Math.cos(b * 1.3 + a * 0.6)

/**
 * A vertex of the vault's arch on the track frame `f` at arc distance `s`: facet column `j` (0 and `facets` its feet, 0 on
 * the track's left), `layer` 0 the inner shell, 1 the outer. The Thaw's frozen snowmen sit between the two (`iceCaveThaw.ts`).
 */
export function iceCaveArchPoint(f: TrackFrame, s: number, crown: number, j: number, layer: 0 | 1, groundFn: HeightFunction): Vec3 {
  const { halfWidth, wall, sink, facets } = ICE_CAVE
  const a = (Math.PI * j) / facets
  const rough = j === 0 || j === facets ? 0 : wobble(s * 0.02, j)
  const lateral = Math.cos(a) * (halfWidth + layer * wall) + rough * 10
  const x = f.x + f.tz * lateral
  const z = f.z - f.tx * lateral
  const foot = groundFn(x, z) - sink
  const top = f.y + crown + layer * wall + rough * 0.06 * crown
  return { x, y: foot + (top - foot) * Math.sqrt(Math.sin(a)), z }
}

/**
 * The vault as two non-indexed (flat-faceted) geometries: `shell`, the opaque outer shell and its ends, its inside faintly
 * backlit (`aEmissive`), and `ice`, the inner shell with its veins, drawn see-through so the frozen snowmen show between
 * the two (#1382). Caller disposes both.
 */
export function buildIceCaveGeometry(
  table: ArcTable, span: { fromS: number; toS: number }, groundFn: HeightFunction,
): { shell: THREE.BufferGeometry; ice: THREE.BufferGeometry } {
  const { facets } = ICE_CAVE
  const sections = iceCaveRings(span)
  // ring[layer][k][j]: the arch's vertices, inner (0) and outer (1).
  const ring: Vec3[][][] = [[], []]
  const glow: number[][] = []
  for (let k = 0; k <= sections; k++) {
    const s = span.fromS + ((span.toS - span.fromS) * k) / sections
    const f = trackFrameAt(table, s)
    const crown = iceCaveCrown(s - span.fromS)
    glow.push([])
    for (const layer of [0, 1] as const) {
      const row: Vec3[] = []
      for (let j = 0; j <= facets; j++) {
        row.push(iceCaveArchPoint(f, s, crown, j, layer, groundFn))
        if (layer === 0) glow[k].push(Math.max(0, Math.sin(s * 0.03 + 3 * Math.sin(j * 0.9))) ** 6)
      }
      ring[layer].push(row)
    }
  }

  const shell = new FacetBuffer()
  const ice = new FacetBuffer()
  const shade = new THREE.Color()
  for (let k = 0; k < sections; k++) {
    for (let j = 0; j < facets; j++) {
      const [i0, i1] = [ring[0][k], ring[0][k + 1]]
      const height = Math.sin((Math.PI * (j + 0.5)) / facets)
      shade.copy(DEEP_ICE).lerp(ICE, height * (0.75 + 0.25 * wobble(k, j)))
      ice.quad(i0[j], i1[j], i1[j + 1], i0[j + 1], shade, VEIN, [glow[k][j], glow[k + 1][j], glow[k + 1][j + 1], glow[k][j + 1]])
      const [o0, o1] = [ring[1][k], ring[1][k + 1]]
      shade.copy(ICE).lerp(SNOW, 0.4 + 0.6 * height)
      shell.quad(o0[j], o0[j + 1], o1[j + 1], o1[j], shade, BACKLIGHT, BACKLIT)
    }
  }
  // The ends: a band of ice from the inner shell to the outer one.
  for (const k of [0, sections]) {
    for (let j = 0; j < facets; j++) shell.quad(ring[0][k][j], ring[0][k][j + 1], ring[1][k][j + 1], ring[1][k][j], SNOW)
  }
  return { shell: shell.build(), ice: ice.build() }
}

const UNLIT = [0, 0, 0, 0]
const BACKLIT = [1, 1, 1, 1]

/** Flat-faceted triangles with a colour and an `aEmissive` glow per vertex. */
class FacetBuffer {
  private positions: number[] = []
  private colours: number[] = []
  private emissive: number[] = []

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, colour: THREE.Color, glow = VEIN, e = UNLIT) {
    this.tri(a, b, c, colour, glow, e[0], e[1], e[2])
    this.tri(a, c, d, colour, glow, e[0], e[2], e[3])
  }

  private tri(a: Vec3, b: Vec3, c: Vec3, colour: THREE.Color, glow: THREE.Color, ea: number, eb: number, ec: number) {
    for (const [p, e] of [[a, ea], [b, eb], [c, ec]] as const) {
      this.positions.push(p.x, p.y, p.z)
      this.colours.push(colour.r, colour.g, colour.b)
      this.emissive.push(glow.r * e, glow.g * e, glow.b * e)
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3))
    geometry.setAttribute('aEmissive', new THREE.Float32BufferAttribute(this.emissive, 3))
    geometry.computeVertexNormals()
    return geometry
  }
}
