import * as THREE from 'three'
import type { Vec3 } from '@/utils/vec3'
import type { HeightFunction } from '@/utils/terrainNoise'
import { VEIN, type FacetBuffer } from './facetBuffer'
import { sink, wall } from './iceCaveFigures'

/**
 * The ice cave's mouth as the rider sees it from the top of the dive (#3174): a great arch of broken blue ice lying on
 * the vault's front slope, round a hollow that glows from its depths, with icicles over it. The way in is still the low
 * slot under the lip (the near miss); this is what it looks like it leads to. The hollow is lit, not black: skuas are black.
 */

/** The arch's half width across the rails and its reach up the slope from the lip. */
const HALF_WIDTH = 160
const REACH = 125
/** Facets round the arch. */
const AROUND = 16

/** The hollow, arch within arch, each a ledge higher and dimmer than the one inside it: its inner and outer share of the mouth's size, height over the slope, glow. */
const LEDGES = [[0, 0.36, 10, 3.6], [0.36, 0.63, 20, 1.9], [0.63, 0.93, 30, 0.6]] as const
/** The brow, from the hollow out: share of the mouth's size and height over the slope. */
const BROW = [[0.9, 28], [0.98, 58], [1.12, 52], [1.26, -4]] as const

const HOLLOW_ICE = new THREE.Color(0.05, 0.16, 0.4)
const BROW_COLORS = [new THREE.Color(0.16, 0.5, 0.86), new THREE.Color(0.85, 0.95, 1), new THREE.Color(0.42, 0.7, 0.94)]
const ICICLE = new THREE.Color(0.8, 0.94, 1)

/** A point on the vault's outer slope: across the rails, along them from the lip, and over the ice. */
type OnSlope = (lateral: number, u: number, lift: number) => Vec3

/** Whether the mouth's own ice covers a point of the slope, so the vault's relief leaves it alone. */
export const inMouth = (lateral: number, u: number) => Math.abs(lateral) < 1.5 * HALF_WIDTH && u < 1.5 * REACH

/** The broken edge: each facet of the brow sits a little in or out. */
const jag = (i: number, share: number) => 1 + 0.08 * Math.sin(i * 2.4 + share * 9) * Math.sin((Math.PI * i) / AROUND)

/** Adds the mouth to the vault's outer shell. */
export function addIceCaveMouth(shell: FacetBuffer, onSlope: OnSlope, groundFn: HeightFunction) {
  const at = (i: number, share: number, lift: number) => {
    const a = (Math.PI * i) / AROUND
    const r = share * jag(i, share)
    return onSlope(Math.cos(a) * r * HALF_WIDTH, Math.sin(a) * r * REACH, lift)
  }
  // The brow's blocks stand a little higher or lower than their neighbours.
  const brow = (i: number, r: number) => at(i, BROW[r][0], BROW[r][1] + (i % 3) * 5)
  for (let i = 0; i < AROUND; i++) {
    const facet = 1 + 0.22 * Math.sin(i * 5.1)
    LEDGES.forEach(([from, to, lift, glow], r) => {
      const [g0, g1] = [glow * facet, glow * facet * 0.7]
      shell.quad(at(i, from, lift), at(i, to, lift), at(i + 1, to, lift), at(i + 1, from, lift), HOLLOW_ICE, VEIN, [g0, g1, g1, g0])
      if (r) shell.quad(at(i, from, lift), at(i, from, LEDGES[r - 1][2]), at(i + 1, from, LEDGES[r - 1][2]), at(i + 1, from, lift), HOLLOW_ICE, VEIN, [g0, glow * 2, glow * 2, g0])
    })
    for (let r = 1; r < BROW.length; r++) shell.quad(brow(i, r - 1), brow(i, r), brow(i + 1, r), brow(i + 1, r - 1), BROW_COLORS[r - 1])
  }
  // The hollow's front, down to the slot the rails go in by.
  for (const side of [-1, 1]) {
    for (const [from, to, , glow] of LEDGES) {
      const [a, b] = [from * side * HALF_WIDTH, to * side * HALF_WIDTH]
      const [g0, g1] = [glow, glow * 0.7]
      shell.quad(onSlope(a, 1, 29), onSlope(b, 1, 29), onSlope(b, -2, -wall), onSlope(a, -2, -wall), HOLLOW_ICE, VEIN, [g0, g1, g1, g0])
    }
  }
  // The brow's legs, down into the snow either side of the slot.
  const foot = ({ x, z }: Vec3) => ({ x, y: groundFn(x, z) - sink, z })
  for (const side of [-1, 1]) {
    const i = side < 0 ? AROUND : 0
    const [inner, crest, outer] = [onSlope(0.9 * side * HALF_WIDTH, -4, 28), onSlope(1.05 * side * HALF_WIDTH, -26, 50), onSlope(1.3 * side * HALF_WIDTH, -4, 0)]
    shell.quad(inner, crest, foot(crest), foot(inner), BROW_COLORS[0])
    shell.quad(crest, outer, foot(outer), foot(crest), BROW_COLORS[2])
    shell.quad(brow(i, 1), crest, inner, brow(i, 0), BROW_COLORS[0])
    shell.quad(brow(i, 1), crest, outer, brow(i, 3), BROW_COLORS[1])
  }
  // Icicles from the brow down over the hollow, ending well above the rails' way in.
  for (let i = 2; i <= AROUND - 2; i++) {
    const a = (Math.PI * i) / AROUND
    const l = Math.cos(a) * 0.97 * HALF_WIDTH
    const u = Math.sin(a) * 0.97 * REACH
    const long = u * (0.3 + 0.18 * Math.sin(i * 2.7))
    const [p, q, r] = [-1, 0, 1].map((k) => onSlope(l + k * 9, u, k ? 46 : 60))
    const tip = onSlope(l, u - long, 34)
    shell.quad(p, q, tip, tip, ICICLE)
    shell.quad(q, r, tip, tip, ICICLE)
  }
}
