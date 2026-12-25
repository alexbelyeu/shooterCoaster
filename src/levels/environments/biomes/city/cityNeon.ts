import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { GRID_UNIFORMS, gridLitGlsl, LOCKDOWN_AGE } from './gridLights'
import type { NeonColor, NeonSign, Tower } from './cityLayout'
import { sceneSeconds } from '@/testing/e2eState'
import { patchShader } from '../../shared/patchShader'
import { groundedBaseY } from '../../shared/trackScatter'
import type { HeightFunction } from '@/utils/terrainNoise'

/** sRGB neon; the material scales them past the bloom threshold. */
export const NEON_RGB: Record<NeonColor, number> = { magenta: 0xff2fb0, cyan: 0x2ee8ff, amber: 0xffa424 }

/** How far past white the neon burns, so the bloom picks it up. */
export const NEON_GAIN = 2.2

/** How a sign lights (#324): steady, light bands chasing along it, blinking on and off, steady with a stutter now and then, or an `alarm`: dark until `along` seconds into the lockdown, then steady (#2291). */
const NEON_PATTERNS = ['steady', 'chase', 'blink', 'flicker', 'alarm'] as const
export type NeonPattern = (typeof NEON_PATTERNS)[number]

function hash01(i: number, salt: number): number {
  return Math.abs(Math.sin(i * salt + 311.7) * 43758.5453) % 1
}

/** By a hash of the sign's index, so the city's seeded layout is untouched. */
function neonPattern(i: number): NeonPattern {
  const h = hash01(i, 127.1)
  return h < 0.4 ? 'chase' : h < 0.6 ? 'blink' : h < 0.75 ? 'flicker' : 'steady'
}

/**
 * Sets `box`'s `aNeon` for `createNeonMaterial`: (distance along its long axis from `along(v)`, 0, `seed`, `pattern`).
 * `box` is non-indexed; returns it.
 */
export function withNeon(box: THREE.BufferGeometry, pattern: NeonPattern, seed = 0, along: (v: number) => number = () => 0): THREE.BufferGeometry {
  const count = box.attributes.position.count
  const neon = new Float32Array(count * 4)
  const index = NEON_PATTERNS.indexOf(pattern)
  for (let v = 0; v < count; v++) {
    neon[v * 4] = along(v)
    neon[v * 4 + 2] = seed
    neon[v * 4 + 3] = index
  }
  box.setAttribute('aNeon', new THREE.BufferAttribute(neon, 4))
  return box
}

/** Every slab as one vertex-coloured geometry, with its `aNeon` (`withNeon`). Caller disposes. */
export function neonGeometry(signs: readonly NeonSign[]): THREE.BufferGeometry {
  return mergePainted(
    signs.map((s, i) => {
      const box = new THREE.BoxGeometry(s.w, s.h, s.d).toNonIndexed()
      const pos = box.attributes.position
      const along = (v: number) => (s.w >= s.h ? pos.getX(v) + s.w / 2 : s.h / 2 - pos.getY(v))
      return paintedAt(withNeon(box, neonPattern(i), hash01(i, 78.233), along), NEON_RGB[s.color], pose([s.x, s.y, s.z], [0, s.yaw, 0]))
    }),
  )
}

/** The scene clock's seconds, shared by every neon material. */
const neonTime = { value: 0 }

/** Each component that draws city neon calls this. */
export function useNeonClock(): void {
  useFrame(({ clock }) => {
    neonTime.value = sceneSeconds(clock.elapsedTime)
  })
}

const neonVertexHead = /* glsl */ `
attribute vec4 aNeon;
varying vec4 vNeon;
varying float vGridLit;
${gridLitGlsl}
`

// On the mains, the sign's lit amount from where it stands (Grid Down, #1406); on the generator, always lit.
const neonVertexBody = /* glsl */ `
vNeon = aNeon;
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
varying vec4 vNeon;
varying float vGridLit;
float neonLevel(vec4 n, float t) {
  float seed = n.z;
  if (n.w < 0.5) return 1.0;
  if (n.w < 1.5) return 0.25 + 0.75 * step(0.45, fract(n.x / 16.0 - t * (0.9 + seed)));
  if (n.w < 2.5) return 0.12 + 0.88 * step(0.3, fract(t * (0.45 + 0.35 * seed) + seed));
  if (n.w > 3.5) return clamp((uLockdownAge - n.x) / 0.15, 0.0, 1.0);
  // Flicker: a stutter of a few frames every few seconds
  float stutter = step(0.86, fract(t * 0.21 + seed));
  float h = fract(sin(floor(t * 15.0) * 12.9898 + seed * 78.233) * 43758.5453);
  return 1.0 - stutter * step(0.45, h) * 0.85;
}
`

/**
 * Unlit neon, burning past white, each sign lit by its pattern; out where Grid Down's blackout is (a dark sign has no
 * pattern), unless on the `generator` (the hero tower's crown). Caller disposes.
 */
export function createNeonMaterial({ generator = false } = {}): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true })
  material.color.setScalar(NEON_GAIN)
  if (generator) material.defines = { CITY_GENERATOR: '' }
  patchShader(material, `city-neon-${generator}`, { uNeonTime: neonTime, uLockdownAge: LOCKDOWN_AGE, ...GRID_UNIFORMS }, {
    common: neonVertexHead,
    begin_vertex: neonVertexBody,
  }, {
    common: neonFragmentHead,
    color_fragment: /* glsl */ `diffuseColor.rgb *= neonLevel(vNeon, uNeonTime) * vGridLit;`,
  })
  return material
}

/** Unit box standing on y = 0: every tower is one instance of it, scaled (`towerMatrix`). Caller disposes. */
export function createTowerGeometry(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
}

const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()

/** How far below its lowest ground a tower's base sits. */
const SINK = 4

/** A tower's instance matrix, its base `SINK` under the lowest ground of its footprint: the skyline stands on slopes (#2334). */
export function towerMatrix(t: Tower, groundFn: HeightFunction): THREE.Matrix4 {
  const base = groundedBaseY(groundFn, t.x, t.z, Math.hypot(t.w, t.d) / 2, SINK)
  return new THREE.Matrix4().compose(_p.set(t.x, base, t.z), _q, _s.set(t.w, t.h + SINK, t.d))
}
