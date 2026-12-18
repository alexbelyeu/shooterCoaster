import * as THREE from 'three'
import { mergePainted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { darkUnder } from './enemyPaint'
import { withEmissivePatch, withRim } from './enemyRim'
import { SCORPION_BODY_COLOR, SCORPION_PINCER_COLOR, SCORPION_LEG_COLOR } from './enemyPalette'
import type { Warmable } from './warmable'

type Vec3 = [number, number, number]

// ── Scorpion (#1343, brief in docs/art/ENEMIES.md): plated shell, pincers, eight scuttling legs + a segmented tail ─────
// Two draw calls (body, tail): the Desert has ~40 enemies on screen at 10 s. The legs move in the shell's vertex shader.

// Dark plum-black chitin with amber legs and claw tips: an amber body sat at ΔE≈9 from the desert cliffs.
const SCORPION_HEAD_COLOR = '#24121e'
const SCORPION_EYE_COLOR = '#ffd166'
const SCORPION_STINGER_COLOR = '#d01a0a'

const _up = new THREE.Vector3(0, 1, 0)
/** A tapered limb from `a` (radius `r0`) to `b` (radius `r1`), open-ended: its joints sit inside the next part. */
function limb(a: Vec3, b: Vec3, r0: number, r1: number, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const dir = new THREE.Vector3(...b).sub(from)
  const length = dir.length()
  const m = new THREE.Matrix4().compose(
    from.addScaledVector(dir, 0.5),
    new THREE.Quaternion().setFromUnitVectors(_up, dir.normalize()),
    new THREE.Vector3(1, 1, 1),
  )
  return paintedAt(new THREE.CylinderGeometry(r1, r0, length, 4, 1, true), color, m)
}

/** Tags a part for the scuttle (`aLeg`): its hip, and its gait (±1, the two sets of four that step in turn; 0 holds still). */
function legTagged(g: THREE.BufferGeometry, hip: Vec3 = [0, 0, 0], gait = 0): THREE.BufferGeometry {
  const a = new Float32Array(g.attributes.position.count * 4)
  for (let i = 0; i < a.length; i += 4) a.set([hip[0], hip[1], hip[2], gait], i)
  g.setAttribute('aLeg', new THREE.BufferAttribute(a, 4))
  return g
}

/** A pincer: arm out to the elbow, forearm in to the wrist, a fat claw with two amber-tipped fingers. */
function scorpionPincer(side: number): THREE.BufferGeometry[] {
  const x = (v: number) => side * v
  return [
    limb([x(1.1), 0.2, 2.9], [x(2.5), 0.4, 3.9], 0.42, 0.34, SCORPION_PINCER_COLOR),
    limb([x(2.5), 0.4, 3.9], [x(1.9), 0.45, 5.3], 0.36, 0.42, SCORPION_PINCER_COLOR),
    paintedAt(new THREE.SphereGeometry(0.75, 6, 4), SCORPION_PINCER_COLOR, pose([x(1.85), 0.45, 5.8], [0, x(0.15), 0], [0.85, 0.65, 1.25])),
    ...[-1, 1].map((f) => paintedAt(new THREE.ConeGeometry(0.26, 1.5, 4), SCORPION_LEG_COLOR,
      pose([x(1.85) + f * 0.28, 0.45, 6.9], [Math.PI / 2, -f * 0.22, 0]))),
  ]
}

/** Hips along the shell, front to back, and how far each leg reaches fore (+) or aft. */
const LEG_ROWS: [z: number, reach: number][] = [[1.7, 0.6], [0.8, 0.2], [-0.1, -0.2], [-1, -0.6]]

/** A leg: up from the hip to an amber knee, down to its foot on the sand. Alternate legs share a gait (a tetrapod). */
function scorpionLeg(side: number, row: number): THREE.BufferGeometry[] {
  const [z, reach] = LEG_ROWS[row]
  const hip: Vec3 = [side * 1.1, 0.1, z]
  const knee: Vec3 = [side * 2.3, 0.85, z + reach]
  const foot: Vec3 = [side * 3.3, -0.65, z + 1.5 * reach]
  const gait = (row % 2 === 0 ? 1 : -1) * side
  return [
    legTagged(limb(hip, knee, 0.24, 0.2, SCORPION_LEG_COLOR), hip, gait),
    legTagged(limb(knee, foot, 0.2, 0.1, SCORPION_LEG_COLOR), hip, gait),
  ]
}

/** Darker underneath and lit from above, the brief's gradient. */
const shaded = (g: THREE.BufferGeometry) => darkUnder(sunShaded(g), -0.7, 0.8, 0.6)

export const SCORPION_GEO = shaded(mergePainted([
  // The head plate, and three plated segments narrowing back to the tail.
  paintedAt(new THREE.SphereGeometry(1.7, 8, 5), SCORPION_HEAD_COLOR, pose([0, 0.25, 2.2], [0, 0, 0], [1, 0.48, 1.1])),
  ...[0, 1, 2].map((i) => paintedAt(new THREE.SphereGeometry(1, 6, 4), SCORPION_BODY_COLOR,
    pose([0, 0.2 + 0.05 * i, 0.8 - 1.05 * i], [0, 0, 0], [1.55 - 0.18 * i, 0.58, 0.78]))),
  ...[-1, 1].map((s) => paintedAt(new THREE.OctahedronGeometry(0.2), SCORPION_EYE_COLOR, pose([s * 0.45, 0.95, 3.1]))),
  ...scorpionPincer(-1),
  ...scorpionPincer(1),
].map((g) => legTagged(g)).concat([-1, 1].flatMap((side) => [0, 1, 2, 3].flatMap((row) => scorpionLeg(side, row))))))

export const SCORPION_TAIL_PIVOT: Vec3 = [0, 0.35, -2]

// Five segments curling up and over, narrowing to the bulb and its red stinger: one mesh, swayed about its root.
export const SCORPION_TAIL_GEO = shaded(mergePainted([
  ...([[0, 0.2, -0.3, 0.62], [0, 1.15, -0.75, 0.58], [0, 2.25, -0.75, 0.54], [0, 3.2, -0.3, 0.5], [0, 3.85, 0.4, 0.46]] as const).map(
    ([x, y, z, r]) => paintedAt(new THREE.SphereGeometry(r, 6, 4), SCORPION_HEAD_COLOR, pose([x, y, z], [0, 0, 0], [1, 1.25, 1.25])),
  ),
  paintedAt(new THREE.SphereGeometry(0.55, 6, 4), SCORPION_BODY_COLOR, pose([0, 4.2, 1.2], [0.6, 0, 0], [1, 0.9, 1.3])),
  paintedAt(new THREE.ConeGeometry(0.34, 1.6, 5), SCORPION_STINGER_COLOR, pose([0, 3.75, 2.05], [Math.PI / 2 + 0.5, 0, 0])),
]))

/** The scuttle's clock (game seconds), set by every scorpion each frame: one program draws them all. */
export const SCORPION_SCUTTLE = { value: 0 }

// Each leg swings fore and aft about its hip and lifts as it swings forward, the two gaits in turn, a ripple running
// from front to back; each scorpion's step is offset by where it stands. Flat shading takes normals from screen
// derivatives, so only positions move.
const SCUTTLE_PARS = /* glsl */ `
attribute vec4 aLeg;
uniform float uScuttle;
`
const SCUTTLE_VERTEX = /* glsl */ `
if (aLeg.w != 0.0) {
  float phase = uScuttle * 14.0 + aLeg.z * 0.9 + modelMatrix[3].x * 0.05 + modelMatrix[3].z * 0.07;
  float swing = 0.4 * sin(phase) * aLeg.w;
  vec3 q = transformed - aLeg.xyz;
  q.xz = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * q.xz;
  q.y += 0.45 * max(0.0, cos(phase) * aLeg.w) * clamp(abs(q.x) / 2.0, 0.0, 1.0);
  transformed = aLeg.xyz + q;
}
`
function withScuttle<T extends THREE.Material>(material: T): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uScuttle = SCORPION_SCUTTLE
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SCUTTLE_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SCUTTLE_VERTEX}`)
  }
  material.customProgramCacheKey = () => `${baseKey}-scorpion-scuttle`
  return material
}

const SCORPION_RIM = { color: '#ffd9a0', intensity: 0.7, power: 2.2 }
const chitin = () => withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.3,
  roughness: 0.35,
  flatShading: true,
}), SCORPION_RIM)
// Lacquered chitin: Standard, so its facets catch the baked sky (scene.environment).
export const SCORPION_SHELL_MAT = withScuttle(chitin())
// The stinger glows: its red vertex colour (the tail's is near black) lights it.
const SCORPION_STING_APPLY = /* glsl */ `totalEmissiveRadiance += vec3(0.8, 0.02, 0.0) * step(0.4, vColor.r);`
export const SCORPION_TAIL_MAT = withEmissivePatch(chitin(), 'scorpion-sting', {}, '', SCORPION_STING_APPLY)

/**
 * A sand wake (#1361, `Scorpion.tsx`): one instanced mesh of low lumps, each tinted by its instance colour. The furrow's
 * ridge of churned sand behind the head, the dark hole the head ploughs (its marker, held apart from the dunes by
 * `sandWake.test.ts`) and pale dust kicked up over it.
 */
export const WAKE_FURROW_MOUNDS = 18
export const WAKE_PLUME_PUFFS = 12
export const WAKE_INSTANCES = WAKE_FURROW_MOUNDS + 1 + WAKE_PLUME_PUFFS
// Turned sand, darker than the sun-dried dunes, so the ridge reads as a line on them from the seat (#1451).
export const WAKE_FURROW_COLOR = 0xa98352
export const WAKE_HOLE_COLOR = 0x3d2410
// Dune sand a shade paler, not cream: thrown dust, not balloons (#1451).
export const WAKE_DUST_COLOR = 0xe6cf9c
// Smooth-shaded and rounder than the dunes' facets: soft dust and turned sand, not rocks (#1361 review).
export const WAKE_GEO = new THREE.IcosahedronGeometry(1, 2)
export const WAKE_MAT = new THREE.MeshStandardMaterial({ roughness: 1 })

/** The wake's program (instanced, instance colours) for ShaderWarmup. */
export const WAKE_SPECIMEN = new THREE.InstancedMesh(WAKE_GEO, WAKE_MAT, 1)
WAKE_SPECIMEN.setColorAt(0, new THREE.Color(WAKE_DUST_COLOR))

/** For ShaderWarmup (`warmable.ts`). */
export const DESERT_ENEMY_WARMUP: readonly Warmable[] = [SCORPION_SHELL_MAT, SCORPION_TAIL_MAT, WAKE_MAT, WAKE_SPECIMEN]
