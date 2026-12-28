import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { GRID_UNIFORMS, gridLitGlsl, LOCKDOWN_AGE } from './gridLights'
import type { NeonColor, NeonSign, Tower } from './cityLayout'
import { type Mass, SINK } from './towerMasses'
import { sceneSeconds } from '@/testing/e2eState'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { GLYPHS } from './signGlyphs'
import { patchShader } from '../../shared/patchShader'
import { groundedBaseY } from '../../shared/trackScatter'
import type { HeightFunction } from '@/utils/terrainNoise'

/** sRGB neon; the material scales them past the bloom threshold. */
export const NEON_RGB: Record<NeonColor, number> = { magenta: 0xff2fb0, cyan: 0x2ee8ff, amber: 0xffa424, lime: 0x7dff3a }

/** How far past white the neon burns, so the bloom picks it up. */
export const NEON_GAIN = 2.2
/** And by daylight (the Sunrise Ride, #2769). */
const SUNRISE_GAIN = 1.3

/** How neon lights (#324): steady, light bands chasing along it, blinking on and off, steady with a stutter now and then, or an `alarm`: dark until `along` seconds into the lockdown, then steady (#2291); or a `sign`'s pictures (#2767). */
const NEON_PATTERNS = ['steady', 'chase', 'blink', 'flicker', 'alarm', 'sign'] as const
export type NeonPattern = (typeof NEON_PATTERNS)[number]

/** The trim's patterns, slab by slab. */
const TRIM: readonly NeonPattern[] = ['chase', 'blink', 'steady', 'chase', 'flicker']

/**
 * Sets `box`'s `aNeon` for `createNeonMaterial`: (distance along its long axis from `along(v)`, 0, `seed`, `pattern`).
 * `box` is non-indexed; returns it.
 */
export function withNeon(box: THREE.BufferGeometry, pattern: NeonPattern, seed = 0, along: (v: number) => number = () => 0): THREE.BufferGeometry {
  const count = box.attributes.position.count
  const neon = new Float32Array(count * 4)
  const index = NEON_PATTERNS.indexOf(pattern)
  for (let v = 0; v < count; v++) neon.set([along(v), 0, seed, index], v * 4)
  box.setAttribute('aNeon', new THREE.BufferAttribute(neon, 4))
  return box
}

/**
 * Every slab as one vertex-coloured geometry, with its `aNeon`: trim's (`withNeon`), or with `pictured` the city's signs',
 * which is the place on a box's face (right, up from the middle), its first picture (-1 for none) plus its seed, and the
 * pattern. A blade shows its pictures on both sides, a band all round but there. Caller disposes.
 */
export function neonGeometry(signs: readonly NeonSign[], pictured = false): THREE.BufferGeometry {
  return mergePainted(
    signs.map((s, i) => {
      const box = new THREE.BoxGeometry(s.w, s.h, s.d).toNonIndexed()
      const { uv } = box.attributes
      const seed = (i * 0.618) % 1
      withNeon(box, pictured ? 'sign' : TRIM[i % TRIM.length], seed, (v) => (s.w >= s.h ? uv.getX(v) * s.w : (1 - uv.getY(v)) * s.h))
      for (let v = 0; pictured && v < uv.count; v++) {
        // A box's first 12 vertices are its sides
        const side = v < 12
        box.attributes.aNeon.setXYZ(v, (uv.getX(v) - 0.5) * (side ? s.d : s.w), (uv.getY(v) - 0.5) * s.h, (s.d > s.w === side ? i % (GLYPHS.length - 1) : -1) + seed)
      }
      return paintedAt(box, NEON_RGB[s.color], pose([s.x, s.y, s.z], [0, s.yaw, 0]))
    }),
  )
}

/** The signs' pictures (`glyphMap`), set by the city that hangs them (`Decorations.tsx`). */
export const GLYPH_MAP: { value: THREE.Texture | null } = { value: null }

/** The scene clock's seconds, shared by every neon material; negative under reduced motion, when only the `alarm` changes. */
const neonTime = { value: 0 }

/** Each component that draws city neon calls this. */
export function useNeonClock(): void {
  useFrame(({ clock }) => {
    neonTime.value = prefersReducedMotion() ? -1 : sceneSeconds(clock.elapsedTime)
  })
}

const neonVertexHead = /* glsl */ `
attribute vec4 aNeon;
varying vec4 vNeon;
varying vec2 vHalf;
varying float vGridLit;
${gridLitGlsl}
`

// On the mains, the sign's lit amount from where it stands (Grid Down, #1406); on the generator, always lit.
const neonVertexBody = /* glsl */ `
vNeon = aNeon;
// A face's corners are all its half size from its middle
vHalf = abs(aNeon.xy);
#ifdef CITY_GENERATOR
vGridLit = 1.0;
#else
vGridLit = gridLit(transformed.xz);
#endif
`

// The patterns in `NEON_PATTERNS` order
const neonFragmentHead = /* glsl */ `
uniform float uNeonTime;
uniform float uLockdownAge;
uniform sampler2D uGlyphs;
varying vec4 vNeon;
varying vec2 vHalf;
varying float vGridLit;
float neonLevel(vec4 n, float t) {
  float seed = n.z;
  if (n.w < 0.5 || (t < 0.0 && n.w < 3.5)) return 1.0;
  if (n.w < 1.5) return 0.25 + 0.75 * step(0.45, fract(n.x / 16.0 - t * (0.9 + seed)));
  if (n.w < 2.5) return 0.12 + 0.88 * step(0.3, fract(t * (0.45 + 0.35 * seed) + seed));
  if (n.w > 3.5) return clamp((uLockdownAge - n.x) / 0.15, 0.0, 1.0);
  // Flicker: a stutter of a few frames every few seconds
  float stutter = step(0.86, fract(t * 0.21 + seed));
  float h = fract(sin(dot(vec2(floor(t * 15.0), seed), vec2(12.9898, 78.233))) * 43758.5453);
  return 1.0 - stutter * step(0.45, h) * 0.85;
}
// A line \`reach\` either side of its middle, \`d\` from it
float line(float d, float reach) {
  return clamp((reach - abs(d)) / fwidth(d) + 0.5, 0.0, 1.0);
}
// A dark board, its pictures and its lit edge, all turned to run up p.y and in the board's short side. Arrows light one
// after another, down a blade or along a band; about one sign in five has a picture that stutters.
vec3 signLight(vec3 color) {
  float glyph = floor(vNeon.z);
  float seed = fract(vNeon.z);
  bool band = vHalf.x > vHalf.y;
  vec4 face = vec4(vNeon.xy, vHalf);
  if (band) face = face.yxwz;
  face /= face.z * 2.0;
  vec2 p = face.xy;
  float count = floor(face.w * 2.0);
  float place = (p.y / face.w * 0.5 + 0.5) * count;
  float k = floor(place);
  vec2 q = vec2(p.x, (place - k - 0.5) * face.w * 2.0 / count) / 0.85;
  if (band) q = glyph < 0.5 ? -q : q.yx;
  float pattern = glyph < 0.5 ? 1.0 : k == floor(seed * 20.0) ? 3.0 : 0.0;
  // No picture (-1) reads the empty margin at the map's edge
  float ink = texture2D(uGlyphs, vec2((glyph + mod(k, 2.0) * min(glyph, 1.0) + q.x + 0.5) / ${GLYPHS.length}.0,
    q.y + 0.5)).r;
  float lit = ink * step(max(abs(q.x), abs(q.y)), 0.5) * neonLevel(vec4((band ? k : -k) * 5.0, 0.0, seed, pattern), uNeonTime * 0.5);
  // Two brackets round the board, open halfway along it; a spine down the faces with no picture
  vec2 e = abs(p) - face.zw + 0.06;
  float edge = glyph < 0.0 ? line(p.x, 0.2) : line(max(e.x, e.y), 0.022) * step(0.3, abs(p.y));
  return color * (0.012 + lit) + 0.007 + edge * color.rbg;
}
`

/**
 * Unlit neon, burning past white, each slab lit by its pattern, the signs by `signLight`; out where Grid Down's blackout is (a dark sign has no
 * pattern), unless on the `generator` (the hero tower's crown). Caller disposes.
 */
export function createNeonMaterial({ generator = false, sunrise = false } = {}): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true })
  material.color.setScalar(sunrise ? SUNRISE_GAIN : NEON_GAIN)
  if (generator) material.defines = { CITY_GENERATOR: '' }
  patchShader(material, `city-neon-${generator}`, { uNeonTime: neonTime, uGlyphs: GLYPH_MAP, uLockdownAge: LOCKDOWN_AGE, ...GRID_UNIFORMS }, {
    common: neonVertexHead,
    begin_vertex: neonVertexBody,
  }, {
    common: neonFragmentHead,
    color_fragment: /* glsl */ `diffuseColor.rgb = (vNeon.w > 4.5 ? signLight(diffuseColor.rgb) : diffuseColor.rgb * neonLevel(vNeon, uNeonTime)) * vGridLit;`,
  })
  return material
}

/** A box without its underside, which no one sees. */
export function openBox(g: THREE.BoxGeometry): THREE.BoxGeometry {
  const index = Array.from(g.index!.array)
  index.splice(g.groups[3].start, g.groups[3].count)
  return g.setIndex(index)
}

/**
 * A unit box standing on y = 0, every mass of the towers one instance of it (`massMatrix`); `aTower`: its tower's x, z and
 * base, and its look. Caller disposes.
 */
export function createTowerGeometry(masses: readonly TowerMass[]): THREE.BufferGeometry {
  const looks = masses.flatMap(({ mass, tower, base }) => [tower.x, tower.z, base, mass.look])
  return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).setAttribute('aTower', new THREE.InstancedBufferAttribute(new Float32Array(looks), 4))
}

/** A box of a tower and where the tower's base stands. */
export interface TowerMass {
  mass: Mass
  tower: Tower
  base: number
}

/** The base of `t`, `SINK` under the lowest ground of its footprint: the skyline stands on slopes (#2334). */
export const towerBase = (t: Tower, groundFn: HeightFunction): number => groundedBaseY(groundFn, t.x, t.z, Math.hypot(t.w, t.d) / 2, SINK)

export function massMatrix({ mass: { x, z, w, d, y, top, yaw }, base }: TowerMass): THREE.Matrix4 {
  const foot = y && y + SINK
  return pose([x, base + foot, z], [0, yaw, 0], [w, top + SINK - foot, d])
}
