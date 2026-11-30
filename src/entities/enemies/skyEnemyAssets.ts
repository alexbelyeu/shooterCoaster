import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { EnemyFleet } from './enemyFleet'
import { withRim } from './enemyRim'
import type { Warmable } from './warmable'
import { KITE_COAT, KITE_GOGGLE, KITE_PANEL, KITE_SAIL, KITE_SKIN, KITE_SPAR } from './enemyPalette'

// Sky Harbour's enemies (briefs in docs/art/ENEMIES.md): the kite raider (#1172). +z faces the rider, +y is up.
// The sky world's `warmup` lists them (`SKY_ENEMY_WARMUP`), so ShaderWarmup compiles every material here.

/** Live kite raiders one fleet draws at once; any past it draw themselves. */
const FLEET_SIZE = 64

/** The sail's diamond: half its span, its top and its (longer) bottom from the cross spar, and its bow. */
const SAIL = { half: 4.2, top: 4.6, bottom: 6.8, bow: 0.55, sparY: 0.9 } as const

/**
 * A bowed diamond sail, thin as a toy kite's: an octahedron pulled into the kite's diamond, its harlequin panels red and
 * yellow (red the readability colour: three of its four front panels).
 */
function sail(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(1, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    p.setXYZ(i, x * SAIL.half, (y > 0 ? y * SAIL.top : y * SAIL.bottom) + (Math.abs(x) > 0.5 ? SAIL.sparY : 0), z * SAIL.bow)
  }
  g.computeVertexNormals()
  return paintedAt(g, (x, y) => (x < 0 && y < SAIL.sparY ? KITE_PANEL : KITE_SAIL), pose([0, 0, 0]))
}

/** Ribbon bows down the kite's tail, red and yellow, trailing behind its bottom tip. */
const TAIL = [0, 1, 2, 3].map((k) =>
  painted(new THREE.ConeGeometry(0.75, 1.6, 4), k % 2 ? KITE_SAIL : KITE_PANEL, [0.3 * Math.sin(k), -SAIL.bottom - 1.4 - 1.7 * k, -0.6 - 0.5 * k], [0, 0, Math.PI / 2]),
)

/** The raider: a goggled sky pirate in a navy coat hanging from the kite's bar, legs dangling. */
const RAIDER = [
  painted(new THREE.BoxGeometry(5.2, 0.35, 0.35), KITE_SPAR, [0, -3.2, 1.3]),
  painted(new THREE.CapsuleGeometry(1.05, 2.0, 2, 6), KITE_COAT, [0, -6.0, 1.5]),
  painted(new THREE.SphereGeometry(1.0, 8, 6), KITE_SKIN, [0, -3.9, 1.7]),
  painted(new THREE.SphereGeometry(1.05, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), KITE_COAT, [0, -3.75, 1.65]),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.34, 6, 4), KITE_GOGGLE, [0.38 * s, -3.85, 2.6])),
  ...[1, -1].map((s) => painted(new THREE.CylinderGeometry(0.28, 0.28, 2.6, 5), KITE_COAT, [1.3 * s, -4.4, 1.45], [0, 0, 0.55 * s])),
  ...[1, -1].map((s) => painted(new THREE.CylinderGeometry(0.32, 0.26, 2.4, 5), KITE_COAT, [0.5 * s, -8.3, 1.5], [0.25, 0, 0.12 * s])),
]

export const KITE_GEO = sunShaded(mergePainted([
  sail(),
  painted(new THREE.BoxGeometry(0.3, SAIL.top + SAIL.bottom, 0.3), KITE_SPAR, [0, (SAIL.top - SAIL.bottom) / 2, SAIL.bow * 0.6]),
  painted(new THREE.BoxGeometry(2 * SAIL.half, 0.3, 0.3), KITE_SPAR, [0, SAIL.sparY, SAIL.bow * 0.3]),
  ...TAIL,
  ...RAIDER,
]))

/** Painted cloth and wood under a warm rim, so its edge picks it out of the peach clouds and the dawn sky. */
export const KITE_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.7,
  metalness: 0,
  flatShading: true,
  side: THREE.DoubleSide,
}), { color: '#fff1d8', intensity: 0.5, power: 2.5 })

/** Every live kite raider in one draw call. */
export const KITE_FLEET = new EnemyFleet(KITE_GEO, KITE_MAT, FLEET_SIZE)

export const SKY_ENEMY_WARMUP: readonly Warmable[] = [KITE_MAT, KITE_FLEET]
