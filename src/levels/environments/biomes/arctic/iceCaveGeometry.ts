import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import { trackFrameAt, type TrackFrame } from '../../shared/trackClearance'
import { smoothstep } from '@/utils/ease'
import { facetBuffer, VEIN } from './facetBuffer'
import * as ICE_CAVE from './iceCaveFigures'
import { addIceCaveMouth, inMouth } from './iceCaveMouth'

export { ICE_CAVE }

const ICE = new THREE.Color(0.5, 0.74, 0.92)
const DEEP_ICE = new THREE.Color(0.28, 0.5, 0.78)
const SNOW = new THREE.Color(0.92, 0.95, 1.0)
/** The outer shell's inside, glowing faintly through the clear inner ice behind the frozen snowmen (#1382). */
const BACKLIGHT = new THREE.Color(0.1, 0.26, 0.48)
const BACKLIT = [1, 1, 1, 1]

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
  const a = (Math.PI * j) / ICE_CAVE.facets
  const rough = j === 0 || j === ICE_CAVE.facets ? 0 : wobble(s * 0.02, j)
  const lateral = Math.cos(a) * (ICE_CAVE.halfWidth + layer * ICE_CAVE.wall) + rough * 10
  const x = f.x + f.tz * lateral
  const z = f.z - f.tx * lateral
  const foot = groundFn(x, z) - ICE_CAVE.sink
  const top = f.y + crown + layer * ICE_CAVE.wall + rough * 0.06 * crown
  return { x, y: foot + (top - foot) * Math.sqrt(Math.sin(a)), z }
}

/** How far the ice outside heaves up at ring `k` (`u` into the cave), facet column `j`: none where its edges or the mouth's own ice join it. */
function relief(k: number, u: number, j: number): number {
  if (k === 0 || j === 0 || j === ICE_CAVE.facets || inMouth(Math.cos((Math.PI * j) / ICE_CAVE.facets) * ICE_CAVE.halfWidth, u)) return 0
  return ICE_CAVE.relief * (0.5 + 0.5 * wobble(k * 2.1, j * 1.9))
}

/**
 * The vault as two non-indexed (flat-faceted) geometries: `shell`, the opaque outer shell and its ends, its inside faintly
 * backlit (`aEmissive`), and `ice`, the inner shell with its veins, drawn see-through so the frozen snowmen show between
 * the two (#1382). Caller disposes both.
 */
export function buildIceCaveGeometry(
  table: ArcTable, span: { fromS: number; toS: number }, groundFn: HeightFunction,
): { shell: THREE.BufferGeometry; ice: THREE.BufferGeometry } {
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
      for (let j = 0; j <= ICE_CAVE.facets; j++) {
        const p = iceCaveArchPoint(f, s, crown, j, layer, groundFn)
        if (layer === 1) p.y += relief(k, s - span.fromS, j)
        row.push(p)
        if (layer === 0) glow[k].push(Math.max(0, Math.sin(s * 0.03 + 3 * Math.sin(j * 0.9))) ** 6)
      }
      ring[layer].push(row)
    }
  }

  const shell = facetBuffer()
  const ice = facetBuffer()
  const shade = new THREE.Color()
  for (let k = 0; k < sections; k++) {
    for (let j = 0; j < ICE_CAVE.facets; j++) {
      const [i0, i1] = [ring[0][k], ring[0][k + 1]]
      const height = Math.sin((Math.PI * (j + 0.5)) / ICE_CAVE.facets)
      shade.copy(DEEP_ICE).lerp(ICE, height * (0.75 + 0.25 * wobble(k, j)))
      ice.quad(i0[j], i1[j], i1[j + 1], i0[j + 1], shade, VEIN, [glow[k][j], glow[k + 1][j], glow[k + 1][j + 1], glow[k][j + 1]])
      const [o0, o1] = [ring[1][k], ring[1][k + 1]]
      shade.copy(DEEP_ICE).lerp(SNOW, Math.min(1, 0.35 + 0.5 * height + 0.5 * wobble(k * 1.9, j * 2.7)))
      shell.quad(o0[j], o0[j + 1], o1[j + 1], o1[j], shade, BACKLIGHT, BACKLIT)
    }
  }
  // The ends: a band of ice from the inner shell to the outer one.
  for (const k of [0, sections]) {
    for (let j = 0; j < ICE_CAVE.facets; j++) shell.quad(ring[0][k][j], ring[0][k][j + 1], ring[1][k][j + 1], ring[1][k][j], SNOW)
  }
  addIceCaveMouth(shell, (lateral, u, lift) => {
    const s = span.fromS + u
    const j = (ICE_CAVE.facets * Math.acos(lateral / (ICE_CAVE.halfWidth + ICE_CAVE.wall))) / Math.PI
    const p = iceCaveArchPoint(trackFrameAt(table, s), s, iceCaveCrown(u), j, 1, groundFn)
    p.y += lift
    return p
  }, groundFn)
  return { shell: shell.build(), ice: ice.build() }
}
