import * as THREE from 'three'
import { mergePainted, painted, paintedAt, placedParts, pose } from '@/levels/environments/shared/paintedParts'
import { withEmissivePatch, withRim } from './enemyRim'
import { SCORPION_BODY_COLOR, SCORPION_PINCER_COLOR, SCORPION_LEG_COLOR } from './enemyPalette'
import type { Warmable } from './warmable'

type Vec3 = [number, number, number]

// ── Scorpion: merged shell + swaying tail + glowing stinger ─────────

// Dark plum-black chitin with amber legs: an amber body sat at ΔE≈9 from the desert cliffs.
const SCORPION_HEAD_COLOR = '#24121e'
function scorpionPincer(side: number): THREE.BufferGeometry[] {
  const arm = pose([side * 2, 0.3, 3.5], [0, side * 0.5, 0])
  const at = (p: [number, number, number], r?: [number, number, number], s?: [number, number, number]) =>
    arm.clone().multiply(pose(p, r, s))
  const box = () => new THREE.BoxGeometry(1.2, 0.8, 3)
  const tip = () => new THREE.SphereGeometry(0.5, 5, 5)
  return [
    paintedAt(box(), SCORPION_PINCER_COLOR, at([0, 0, 1.5])),
    paintedAt(box(), SCORPION_PINCER_COLOR, at([-0.4, 0, 3.2], [0, -0.3, 0], [0.5, 1, 0.6])),
    paintedAt(box(), SCORPION_PINCER_COLOR, at([0.4, 0, 3.2], [0, 0.3, 0], [0.5, 1, 0.6])),
    // Rounded claw tips
    paintedAt(tip(), SCORPION_PINCER_COLOR, at([-0.6, 0, 3.8])),
    paintedAt(tip(), SCORPION_PINCER_COLOR, at([0.6, 0, 3.8])),
  ]
}

/** Two-segment leg: upper angled outward and down, lower bent further at the knee. */
function scorpionLeg(side: number, z: number): THREE.BufferGeometry[] {
  const hip = pose([side * 2.2, -0.2, z]).multiply(pose([0, 0, 0], [0, 0, side * 0.5]))
  const knee = hip.clone().multiply(pose([side * 1.2, -1, 0], [0, 0, side * 0.6]))
  return [
    paintedAt(
      new THREE.CylinderGeometry(0.25, 0.22, 1.5, 4),
      SCORPION_LEG_COLOR,
      hip.multiply(pose([side * 0.5, -0.4, 0], [0, 0, side * 0.3])),
    ),
    paintedAt(new THREE.CylinderGeometry(0.22, 0.15, 1.8, 4), SCORPION_LEG_COLOR, knee.multiply(pose([side * 0.3, -0.6, 0]))),
  ]
}

export const SCORPION_GEO = mergePainted([
  // Cephalothorax (front) and mesosoma (rear, overlapping slightly)
  painted(new THREE.BoxGeometry(3, 1.5, 3.5), SCORPION_BODY_COLOR, [0, 0, 1]),
  painted(new THREE.BoxGeometry(2.5, 1.2, 3), SCORPION_BODY_COLOR, [0, -0.1, -1.2]),
  painted(new THREE.SphereGeometry(1.8, 6, 6), SCORPION_HEAD_COLOR, [0, 0.3, 3.5]),
  painted(new THREE.SphereGeometry(0.35, 5, 5), '#111111', [-0.7, 1, 4]),
  painted(new THREE.SphereGeometry(0.35, 5, 5), '#111111', [0.7, 1, 4]),
  ...scorpionPincer(-1),
  ...scorpionPincer(1),
  ...[-1, 1].flatMap((side) => [1.5, 0.5, -0.5, -1.5].flatMap((z) => scorpionLeg(side, z))),
])

export const SCORPION_TAIL_PIVOT: [number, number, number] = [0, 0.5, -2.5]

// Chain of spheres curling up and over, tipped by the red stinger: one mesh, so a
// scorpion is two draw calls (body, tail): the Desert has ~40 enemies on screen at 10 s.
const SCORPION_STINGER_COLOR = '#d01a0a'
export const SCORPION_TAIL_GEO = mergePainted([
  painted(placedParts(
    ([[0, 0.5, 0], [0, 1.5, -0.3], [0, 2.8, -0.2], [0, 3.8, 0.3], [0, 4.5, 1.0]] as Vec3[]).map((at) =>
      [new THREE.SphereGeometry(0.7, 5, 5), at],
    ),
  ), SCORPION_HEAD_COLOR),
  painted(new THREE.ConeGeometry(0.6, 2, 4).rotateX(0.5), SCORPION_STINGER_COLOR, [0, 4.8, 1.8]),
])

const SCORPION_RIM = { color: '#ffd9a0', intensity: 0.7, power: 2.2 }
// Lacquered chitin: Standard, so its facets catch the baked sky (scene.environment).
export const SCORPION_SHELL_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.3,
  roughness: 0.35,
  flatShading: true,
}), SCORPION_RIM)
// The stinger glows: its red vertex colour (the tail's is near black) lights it.
const SCORPION_STING_APPLY = /* glsl */ `totalEmissiveRadiance += vec3(0.8, 0.02, 0.0) * step(0.5, vColor.r);`
export const SCORPION_TAIL_MAT = withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.3,
  roughness: 0.35,
  flatShading: true,
}), SCORPION_RIM), 'scorpion-sting', {}, '', SCORPION_STING_APPLY)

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
