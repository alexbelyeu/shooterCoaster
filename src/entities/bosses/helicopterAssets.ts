import * as THREE from 'three'
import { mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import { cityMachineMaterial } from '@/entities/enemies/cityEnemyAssets'
import { clamp01 } from './bossCycle.hot'
import { HELI_LAYOUT } from './bossSpecs'
import type { Warmable } from '@/entities/enemies/warmable'

// The Helicopter (Neon Metropolis's finale, #325; brief in docs/art/ENEMIES.md). Only Helicopter.tsx imports this, so it
// rides in the city's world chunk; the dormant boss is mounted with the level, so ShaderWarmup's scene pass compiles it.
// +z is the nose, +y up. Its paint follows the hover drone's: a dark frame the rim lights, bright paint that burns
// (`cityMachineMaterial`), so it shares the drone's program.

const HULL = '#262b38'
const HULL_TOP = '#3c4354'
const BELLY = '#1a1d26'
const CYAN = '#2ee8ff'
const MAGENTA = '#ff2fb0'
const RED = '#ff2a3a'
/** Its edges burn red-orange: the rails and its drones are cyan, the windows violet and pink (#2721). */
const RIM = '#ff3a1a'
/** Dark enough not to burn: his weak points are the brightest things on him. */
const GLASS = '#0e4a66'
const LAMP = '#fff1b8'
const AMBER = '#ffb020'
const BEAM_COLOR = new THREE.Color('#fff4d0')

const { rotorRadius, rotorY, tailRotor } = HELI_LAYOUT
const TAIL_Z = tailRotor[2]

/** Cabin, tail boom, fin, skids, the canopy's glass and the lights along it. */
export const HELI_BODY_GEO = mergePainted([
  // Cabin: a squat egg, the dark belly under a lighter top.
  painted(new THREE.SphereGeometry(1, 10, 7).scale(48, 42, 78), HULL),
  painted(new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(44, 30, 66), HULL_TOP, [0, 12, -6]),
  painted(new THREE.BoxGeometry(70, 14, 110), BELLY, [0, -36, 0]),
  // Engine cowling and mast under the rotor.
  painted(new THREE.CylinderGeometry(24, 30, 26, 8), HULL_TOP, [0, 40, -12]),
  painted(new THREE.CylinderGeometry(6, 8, 22, 6), BELLY, [0, 56, 0]),
  // Tail boom tapering to the fin.
  painted(new THREE.CylinderGeometry(15, 7, -TAIL_Z - 50, 8), HULL, [0, 12, (TAIL_Z - 50) / 2], [Math.PI / 2, 0, 0]),
  painted(new THREE.BoxGeometry(6, 64, 34), HULL_TOP, [0, 30, TAIL_Z - 6], [-0.35, 0, 0]),
  painted(new THREE.BoxGeometry(60, 4, 22), HULL_TOP, [0, 12, TAIL_Z + 24]),
  // Each side: a magenta stripe down the boom, a skid on its struts, a window and a nav light (cyan to starboard, red to port).
  ...[-1, 1].flatMap((s) => [
    painted(new THREE.BoxGeometry(2, 5, -TAIL_Z - 80), MAGENTA, [s * 13, 14, (TAIL_Z - 40) / 2]),
    painted(new THREE.CylinderGeometry(3, 3, 150, 6), BELLY, [s * 38, -62, 4], [Math.PI / 2, 0, 0]),
    ...[40, -30].map((z) => painted(new THREE.BoxGeometry(4, 26, 4), BELLY, [s * 34, -50, z], [0, 0, s * 0.25])),
    painted(new THREE.BoxGeometry(2, 18, 34), GLASS, [s * 47, 8, 16]),
    painted(new THREE.SphereGeometry(5, 6, 4), s > 0 ? CYAN : RED, [s * 62, -6, 0]),
    painted(new THREE.BoxGeometry(14, 6, 6), s > 0 ? CYAN : RED, [s * 55, -6, 0]),
  ]),
  // The windscreen.
  painted(new THREE.SphereGeometry(1, 10, 4, Math.PI / 2 - 0.75, 1.5, 0.85, 0.6).scale(49, 43, 80), GLASS, [0, 2, 0]),
  // A red beacon on the fin and one under the belly.
  painted(new THREE.SphereGeometry(5, 6, 4), RED, [0, 64, TAIL_Z - 14]),
  painted(new THREE.SphereGeometry(4, 6, 4), RED, [0, -45, -30]),
])

/** Its frame: the hull, and every weak point's housing (the hit flash swaps it out per part). */
export const HELI_MAT = cityMachineMaterial(RIM)

/** Two blades in the body's paint, turned by the rotor group. */
export const HELI_BLADES_GEO = mergePainted([
  painted(new THREE.BoxGeometry(rotorRadius * 2, 3, 14), BELLY),
  painted(new THREE.BoxGeometry(14, 3, rotorRadius * 2), BELLY),
])

export const HELI_ROTOR_AT: [number, number, number] = [0, rotorY, 0]

/**
 * The spinning main rotor's blur (#2721): a thin rim, a streak behind each of the four blades' tips that fades out before
 * the next, and nothing inside it, so the street stays clear through it. Unit radius, in the xz plane.
 */
export const HELI_ROTOR_BLUR_GEO = shaded(
  new THREE.RingGeometry(0.988, 1, 48).rotateX(-Math.PI / 2),
  new THREE.Color('#ffffff'),
  // The .01 keeps rounding from putting a tip at the last streak's dark end.
  (x, z) => (1 - ((Math.atan2(z, x) / (Math.PI / 2) + 4.01) % 1)) ** 2,
)

/** The searchlight: a drum on a yoke under the nose, its lens burning warm white. */
export const HELI_SEARCHLIGHT_GEO = mergePainted([
  painted(new THREE.BoxGeometry(10, 22, 10), BELLY, [0, 12, -6]),
  painted(new THREE.CylinderGeometry(18, 15, 30, 10), HULL_TOP, [0, 0, 0], [Math.PI / 2, 0, 0]),
  painted(new THREE.CylinderGeometry(16, 16, 3, 12), LAMP, [0, 0, 16], [Math.PI / 2, 0, 0]),
])

/** The tail rotor: a burning magenta ring on its hub, its blades, in the yz plane (it spins about x). */
export const HELI_TAIL_ROTOR_GEO = mergePainted([
  painted(new THREE.CylinderGeometry(7, 7, 10, 8), BELLY, [-4, 0, 0], [0, 0, Math.PI / 2]),
  painted(new THREE.TorusGeometry(30, 3.5, 4, 18), MAGENTA, [0, 0, 0], [0, Math.PI / 2, 0]),
  painted(new THREE.BoxGeometry(3, 58, 7), HULL_TOP, [2, 0, 0]),
  painted(new THREE.BoxGeometry(3, 7, 58), HULL_TOP, [2, 0, 0]),
])

/** The main rotor's hub: a cap on the mast ringed in amber, the last weak point. */
export const HELI_HUB_GEO = mergePainted([
  painted(new THREE.CylinderGeometry(20, 24, 16, 8), HULL_TOP, [0, 0, 0]),
  painted(new THREE.TorusGeometry(24, 4, 4, 16), AMBER, [0, 0, 0], [Math.PI / 2, 0, 0]),
  painted(new THREE.SphereGeometry(12, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), AMBER, [0, 8, 0]),
])

/** The hub's own material, so its glow can pulse once it is the target (the same program as `HELI_MAT`). */
export const HELI_HUB_MAT = cityMachineMaterial(AMBER)
HELI_HUB_MAT.emissive.set(AMBER)
HELI_HUB_MAT.emissiveIntensity = 0

/**
 * The searchlight's beam: an open cone with its apex at the origin along +z, radius `BEAM_SPREAD` at z = 1 (scaled to its
 * length). Added light, brightest at the lamp and fading to nothing at the street, so it tints what it crosses.
 */
export const BEAM_SPREAD = 0.2
export const HELI_BEAM_GEO = shaded(
  new THREE.ConeGeometry(BEAM_SPREAD, 1, 20, 6, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
  BEAM_COLOR,
  (_x, z) => clamp01(1 - z) ** 2,
)

/** The spot on the street: a unit disc lying flat, bright in the middle. */
export const HELI_SPOT_GEO = shaded(unitDisc(), BEAM_COLOR, (x, z) => clamp01(1 - Math.hypot(x, z)) ** 2)

/** A unit disc in the xz plane. */
function unitDisc(): THREE.BufferGeometry {
  return new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
}

/** Paints `g` in `color` times `k(x, z)`. */
function shaded(g: THREE.BufferGeometry, color: THREE.Color, k: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const a = k(pos.getX(i), pos.getZ(i))
    colors.set([color.r * a, color.g * a, color.b * a], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** Additive, so it brightens what is behind it and never darkens; its opacity fades it in and out. */
export const HELI_BEAM_MAT = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  fog: false,
})

/** The main rotor's streaks: the beam's program, so they add light and never veil what is behind. */
export const HELI_ROTOR_BLUR_MAT = HELI_BEAM_MAT.clone()
HELI_ROTOR_BLUR_MAT.opacity = 0.7

/** The engine fire (#2651): a tongue of flame along +z, hottest at its root, unit length; the beam's program in orange. */
export const HELI_FIRE_GEO = shaded(
  new THREE.ConeGeometry(0.17, 1, 7, 6, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
  new THREE.Color('#ffffff'),
  (_x, z) => 2 * clamp01(1 - z),
)
export const HELI_FIRE_MAT = HELI_BEAM_MAT.clone()
HELI_FIRE_MAT.color.set('#ff4a08')
HELI_FIRE_MAT.opacity = 0.75

/** For ShaderWarmup (`warmable.ts`). */
export const HELICOPTER_WARMUP: readonly Warmable[] = [HELI_MAT, HELI_ROTOR_BLUR_MAT, HELI_HUB_MAT, HELI_BEAM_MAT, HELI_FIRE_MAT]
