import * as THREE from 'three'
import { mergePainted, painted, paintedAt, paintedPolygon, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { bent, fin, grin, recolor } from './enemyPaint'
import { withEmissivePatch, withRim } from './enemyRim'
import {
  SHARK_TOP as SHARK_TOP_HEX, SHARK_BELLY as SHARK_BELLY_HEX, JELLY_COLORS,
  FFISH_BACK, FFISH_BODY, FFISH_BELLY, FFISH_FIN, FFISH_FIN_EDGE, FFISH_EYE_RING,
} from './enemyPalette'
import type { Warmable } from './warmable'

// The Ocean's shark as a character (#813, brief in docs/art/ENEMIES.md): a toy shark, long nose, big dorsal and a
// red-gummed grin. Every part is vertex-painted and merged per moving part, body and tail; +z is the nose, +y up.
// Only the ocean world imports it (its `OCEAN_ENEMY_WARMUP` in `World.warmup`), so ShaderWarmup compiles every material here.

type Vec3 = [number, number, number]

const SHARK_TOP = new THREE.Color(SHARK_TOP_HEX)
const SHARK_SPINE = new THREE.Color('#2a465c')
const SHARK_BELLY = new THREE.Color(SHARK_BELLY_HEX)
const SHARK_GILL = '#1a2a38'
const SHARK_GUM = '#a83a3a'
const SHARK_TOOTH = '#f6f2e4'
const SHARK_EYE = '#0b0e13'

/** The tail's pivot, where the body narrows (model units): it sweeps about y from here. */
export const SHARK_TAIL_ROOT: Vec3 = [0, 0, -2.5]

/** A lathe profile (radius, length along the nose) turned to run along +z, a little flatter than it is wide. */
function torso(profile: number[][], at: Vec3): THREE.BufferGeometry {
  const lathe = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 8)
  return paintedAt(lathe, SHARK_TOP, pose(at, [Math.PI / 2, 0, 0], [1, 1, 0.88]))
}

/** Counter-shading: steel-blue back darkening along the spine, a white belly below the flank line. */
function counterShaded(g: THREE.BufferGeometry, y0: number): THREE.BufferGeometry {
  return recolor(g, (_x, y, _z, c) => c.copy(SHARK_BELLY)
    .lerp(SHARK_TOP, THREE.MathUtils.smoothstep(y, y0 - 0.7, y0))
    .lerp(SHARK_SPINE, THREE.MathUtils.smoothstep(y, 1.3, 2.3)))
}

/** A fin standing up from its root, its outline drawn as (distance back, height). */
const finUp = (outline: [number, number][], thickness: number, at: Vec3, color: THREE.ColorRepresentation = SHARK_TOP) =>
  paintedAt(fin(outline, thickness), color, pose(at, [0, Math.PI / 2, 0]))

/** Grin: the gums' half-widths and lift, so the teeth can follow its curve. */
const GRIN_AT: Vec3 = [0, -1.3, 6.2]
const GRIN_SIZE: Vec3 = [1.45, 0.34, 0.85]
const grinY = (x: number) => GRIN_AT[1] + GRIN_SIZE[1] * 0.9 * (x / GRIN_SIZE[0]) ** 2
const grinZ = (x: number) => GRIN_AT[2] + GRIN_SIZE[2] * Math.sqrt(Math.max(0, 1 - (x / GRIN_SIZE[0]) ** 2))

function teeth(): THREE.BufferGeometry[] {
  const upper = [-0.9, -0.45, 0, 0.45, 0.9].map((x) =>
    painted(new THREE.ConeGeometry(0.14, 0.42, 3), SHARK_TOOTH, [x, grinY(x) + 0.05, grinZ(x) - 0.12], [Math.PI, 0, 0]))
  const lower = [-0.65, 0, 0.65].map((x) =>
    painted(new THREE.ConeGeometry(0.12, 0.32, 3), SHARK_TOOTH, [x, grinY(x) - 0.2, grinZ(x) - 0.2]))
  return [...upper, ...lower]
}

/** Head, torso, dorsal, pectorals, gills, grin and eyes: everything in front of `SHARK_TAIL_ROOT`. */
export const SHARK_BODY_GEO = sunShaded(mergePainted([
  counterShaded(torso([[0, -2.7], [1.55, -2.6], [2.15, -1], [2.6, 1], [2.62, 3], [2.35, 5], [1.8, 6.6], [1, 7.7], [0.35, 8.2], [0, 8.35]], [0, 0, 0]), -0.4),
  // A tall dorsal, its trailing edge curved like a sickle, and the second dorsal by the tail.
  finUp([[-1.7, 0], [1.3, 0], [0.95, 1.2], [2.1, 3.7], [0.25, 2.1]], 0.36, [0, 2.05, 0.9]),
  // Pectorals swept back and drooping, as the toy holds them.
  ...[-1, 1].map((s) => paintedAt(fin([[0, -0.9], [3.4, 1.7], [2.6, 2], [0, 0.9]], 0.28), SHARK_TOP,
    pose([s * 2.1, -1.2, 3.1], [-Math.PI / 2, s * 0.45, 0], [s, 1, 1]))),
  // Three gill slits a side, behind the eye.
  ...[-1, 1].flatMap((s) => [3.9, 4.35, 4.8].map((z) =>
    painted(new THREE.BoxGeometry(0.12, 1.35, 0.16), SHARK_GILL, [s * 2.47, -0.15, z], [0, 0, s * 0.12]))),
  // The grin: red gums with the corners up, white teeth.
  paintedAt(grin(new THREE.SphereGeometry(1, 8, 3)), SHARK_GUM, pose(GRIN_AT, [0.2, 0, 0], GRIN_SIZE)),
  ...teeth(),
  // Black eyes, each with one glint.
  ...[-1, 1].flatMap((s) => [
    paintedAt(new THREE.SphereGeometry(0.42, 6, 4), SHARK_EYE, pose([s * 1.85, 0.55, 5.7])),
    paintedAt(new THREE.OctahedronGeometry(0.14, 0), '#ffffff', pose([s * 2.05, 0.75, 5.95])),
  ]),
]))

/** From `SHARK_TAIL_ROOT` (its origin) back: the narrowing tail and the crescent fin, the upper lobe the longer. */
export const SHARK_TAIL_GEO = sunShaded(mergePainted([
  counterShaded(torso([[0, -4.6], [0.45, -4.3], [0.8, -3], [1.25, -1.5], [1.6, 0], [1.4, 0.6], [0, 0.7]], [0, 0, 0]), -0.25),
  finUp([[-0.6, -0.4], [1.7, -1.9], [1, 0.1], [2.6, 3.4], [-0.4, 0.9]], 0.3, [0, 0, -4]),
  finUp([[-0.5, 0], [0.6, 0], [0.7, 0.9]], 0.2, [0, 1, -0.6]),
]))

const SHARK_RIM = { color: '#e0f4ff', intensity: 0.65, power: 2.5 }
export const SHARK_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.38, metalness: 0.12, flatShading: true,
}), SHARK_RIM)

// ── Jellyfish: ribbed bell, glowing core, tentacles that lag (#1861) ──
/** The bell's margin; everything below it (tentacles, oral arms) sways in the vertex shader, and reads paler. */
const JELLY_MARGIN_Y = -0.5
const JELLY_RIBS = 8
const JELLY_TENTACLES = 6
const JELLY_TENTACLE_LENGTH = 5.5
/** The outer bell from the crown down to the margin, and its underside back in to the mouth: (radius, height). */
const JELLY_BELL_OUTER = [[0, 3], [1.6, 2.7], [2.6, 1.9], [3.1, 0.7], [3.05, -0.25]]
const JELLY_BELL_UNDER = [[3.05, -0.25], [2.2, 0.35], [0, 1.1]]

const bellLathe = (profile: number[][], shade: number) =>
  painted(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), JELLY_RIBS * 2), new THREE.Color().setScalar(shade))

/** Ribs standing out between their valleys and painted light, the margin scalloped between them, the underside darker. */
function jellyBell(): THREE.BufferGeometry {
  const g = mergePainted([bellLathe(JELLY_BELL_OUTER, 1), bellLathe(JELLY_BELL_UNDER, 0.62)])
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const rib = Math.cos(JELLY_RIBS * Math.atan2(z, x))
    const margin = 1 - THREE.MathUtils.smoothstep(p.getY(i), -0.25, 0.7)
    p.setXYZ(i, x * (1 + 0.05 * rib), p.getY(i) - 0.1 * margin * (1 - rib), z * (1 + 0.05 * rib))
  }
  g.computeVertexNormals()
  return recolor(g, (x, _y, z, c) => {
    if (c.g > 0.9) c.setScalar(0.76 + 0.12 * (1 + Math.cos(JELLY_RIBS * Math.atan2(z, x))))
  })
}

/** A tentacle hanging from under the margin, kinked a little so it never reads as a stick. */
function jellyTentacle(a: number): THREE.BufferGeometry {
  const tube = new THREE.CylinderGeometry(0.14, 0.05, JELLY_TENTACLE_LENGTH, 3, 5, true)
  const curled = bent(tube.translate(0, -JELLY_TENTACLE_LENGTH / 2, 0), (h) => [0.25 * Math.sin(h * 1.4 + a), 0])
  return painted(curled, '#fff', [Math.cos(a) * 2.5, JELLY_MARGIN_Y + 0.2, Math.sin(a) * 2.5], [0, -a, 0])
}

/** A frilled oral arm, a wavy ribbon down from the mouth. */
function jellyOralArm(a: number): THREE.BufferGeometry {
  const ribbon = bent(new THREE.PlaneGeometry(0.5, 4, 1, 4).translate(0, -2, 0), (h) => [0.15 * Math.sin(h * 1.7), 0.4 * Math.sin(h * 2.4)])
  return painted(ribbon, '#fff', [Math.cos(a) * 0.35, 1.1, Math.sin(a) * 0.35], [0, a, 0])
}

/**
 * The glowing core, the ribbed bell, four oral arms and six tentacles as one geometry and one single-pass material: one
 * draw call a jellyfish (#937: level3's lines float a dozen or more in view at once). The core comes first, so it draws
 * under the bell; it is painted black and the material lights it itself, opaque (`JELLY_CORE_APPLY`).
 */
export const JELLY_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 6, 4), 0, pose([0, 1.2, 0], [0, 0, 0], [1.25, 0.8, 1.25])),
  jellyBell(),
  ...Array.from({ length: 4 }, (_, i) => jellyOralArm((i / 4) * Math.PI * 2 + Math.PI / 4)),
  ...Array.from({ length: JELLY_TENTACLES }, (_, i) => jellyTentacle((i / JELLY_TENTACLES) * Math.PI * 2)),
])

/** The jellies' swim clock (game seconds), set by every live `Jellyfish` each frame: one value for all of them. */
export const JELLY_SWIM = { value: 0 }

const JELLY_SWIM_PARS = /* glsl */ `
uniform float uJellySwim;
varying float vJellyDrop;
`

// The bell pulses (its margin squeezes in, the crown lifts), and each jelly keeps its own phase from where it floats.
// Below the margin the squeeze arrives later the further down it goes and a wave runs down to the tips: the tentacles lag.
const JELLY_SWIM_MOVE = /* glsl */ `
{
  float ph = uJellySwim * 2.4 + modelMatrix[3].x * 0.13 + modelMatrix[3].z * 0.17;
  float drop = clamp((${JELLY_MARGIN_Y.toFixed(1)} - transformed.y) / ${JELLY_TENTACLE_LENGTH.toFixed(1)}, 0.0, 1.0);
  vJellyDrop = drop;
  if (drop == 0.0) {
    float rim = clamp(1.0 - transformed.y / 3.0, 0.0, 1.0);
    transformed.xz *= 1.0 - 0.1 * sin(ph) * rim;
    transformed.y += 0.15 * sin(ph) * (1.0 - rim);
  } else {
    float lag = sin(ph - drop * 2.6);
    float a = atan(transformed.z, transformed.x);
    float sway = 0.7 * drop * drop;
    transformed.xz *= 1.0 - 0.1 * lag;
    transformed.x += sin(ph * 0.7 - drop * 5.0 + a) * sway;
    transformed.z += cos(ph * 0.6 - drop * 4.0 + a) * sway;
    transformed.y += 0.35 * drop * lag;
  }
}
`

const JELLY_CORE_PARS = 'varying float vJellyDrop;'
// The core lights itself (black paint marks it); the tentacles and arms read paler than the bell.
const JELLY_CORE_APPLY = /* glsl */ `{
  float core = step(vColor.g, 0.5);
  diffuseColor = mix(diffuseColor, vec4(diffuse, 1.0), core);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.35 * step(0.001, vJellyDrop));
  totalEmissiveRadiance += diffuse * 1.5 * core;
}`

function withJellySwim<T extends THREE.Material>(material: T): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uJellySwim = JELLY_SWIM
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${JELLY_SWIM_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${JELLY_SWIM_MOVE}`)
  }
  material.customProgramCacheKey = () => `${baseKey}-jelly-swim`
  return material
}

/** Charge the Jelly (#1374): each charge glows the whole jelly a step brighter cyan-white and makes it less see-through. */
const JELLY_CHARGE_GLOW = '#bff8ff'
const JELLY_CHARGE_LOOK = [
  { glow: 0, opacity: 0.55 },
  { glow: 0.45, opacity: 0.68 },
  { glow: 1, opacity: 0.8 },
] as const

function jellyMat(c: string, glow: number, opacity: number) {
  return withJellySwim(withEmissivePatch(withRim(
    new THREE.MeshPhongMaterial({
      color: c, emissive: JELLY_CHARGE_GLOW, emissiveIntensity: glow, vertexColors: true, transparent: true, opacity,
      flatShading: true, side: THREE.DoubleSide, forceSinglePass: true,
    }),
    { color: c, intensity: 0.8, power: 2 },
  ), 'jelly-core', {}, JELLY_CORE_PARS, JELLY_CORE_APPLY))
}

/** A jelly's material by its charge (0 at rest, 1 and 2 charged), then its colour: made at load, one program for all. */
export const JELLY_CHARGE_MATS = JELLY_CHARGE_LOOK.map(({ glow, opacity }) => JELLY_COLORS.map((c) => jellyMat(c, glow, opacity)))
export const JELLY_MATS = JELLY_CHARGE_MATS[0]
export const JELLY_COLOR_COUNT = JELLY_COLORS.length

// ── Flying fish: a silver dart, two fanned wing-fins (#1861) ──────
// +z is the nose. The body is a lathe laterally pressed, counter-shaded steel back → silver flank → white belly.

/** (radius, distance from the tail's root to the nose) */
const FFISH_PROFILE = [[0, 0], [0.35, 0.15], [0.55, 0.9], [1, 2.2], [1.3, 3.4], [1.25, 4.4], [0.95, 5.2], [0.5, 5.8], [0, 6.1]]
const FFISH_TAIL_ROOT = -1.6
const FFISH_BACK_C = new THREE.Color(FFISH_BACK)
const FFISH_BODY_C = new THREE.Color(FFISH_BODY)
const FFISH_BELLY_C = new THREE.Color(FFISH_BELLY)
const FFISH_FIN_C = new THREE.Color(FFISH_FIN)
const FFISH_EDGE_C = new THREE.Color(FFISH_FIN_EDGE)

/** Back to belly by height, and the scales in a checker a shade apart (the brief's scale gradient). */
function ffishBody(): THREE.BufferGeometry {
  const lathe = new THREE.LatheGeometry(FFISH_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 8)
  const g = paintedAt(lathe, FFISH_BODY, pose([0, 0, FFISH_TAIL_ROOT], [Math.PI / 2, 0, 0], [0.75, 1, 1]))
  return recolor(g, (x, y, z, c) => {
    const ring = FFISH_PROFILE.findIndex(([, d]) => Math.abs(d - (z - FFISH_TAIL_ROOT)) < 0.01)
    const facet = Math.round(Math.atan2(y, x / 0.75) / (Math.PI / 4))
    c.copy(FFISH_BELLY_C).lerp(FFISH_BODY_C, THREE.MathUtils.smoothstep(y, -0.75, -0.15))
      .lerp(FFISH_BACK_C, THREE.MathUtils.smoothstep(y, 0.35, 1.0))
    c.multiplyScalar((ring + facet) % 2 ? 1.06 : 0.96)
  })
}

/**
 * A fin-membrane as a fan from `centre` to its edge points: ray tips raised, the notches between them lowered, so the
 * flat-shaded pleats show the rays; pale membrane at the root, the cyan edge at the rim.
 */
function finFan(centre: Vec3, edge: Vec3[]): THREE.BufferGeometry {
  const corners: number[] = []
  for (let i = 0; i < edge.length - 1; i++) corners.push(...centre, ...edge[i], ...edge[i + 1])
  const g = paintedPolygon(corners, FFISH_FIN)
  const reach = Math.max(...edge.map(([x, , z]) => Math.hypot(x - centre[0], z - centre[2])))
  return recolor(g, (x, _y, z, c) => {
    c.copy(FFISH_FIN_C).lerp(FFISH_EDGE_C, THREE.MathUtils.smoothstep(Math.hypot(x - centre[0], z - centre[2]) / reach, 0.45, 0.95))
  })
}

/** Leading edge at the root, out to the tip, then back along the scalloped trailing edge to the root. */
const FFISH_WING_EDGE: Vec3[] = [
  [0, 0, 1.05], [2.6, 0.06, 1], [5.4, 0.12, -0.2], [4.9, -0.05, -0.75], [4.9, 0.12, -1.35], [4.1, -0.05, -1.45],
  [3.8, 0.1, -1.95], [3, -0.05, -1.7], [2.4, 0.08, -1.9], [1.6, -0.04, -1.2], [0.9, 0.05, -1.1], [0, 0, -0.1],
]
const FFISH_WING_CENTRE: Vec3 = [0.2, 0, 0.5]

/** A right pectoral wing-fin, root at the origin, spread along +x; the left is the same mirrored. */
export const FFISH_WING_GEO = finFan(FFISH_WING_CENTRE, FFISH_WING_EDGE)

/** A small pelvic fin under the belly, the wing-fin's shape (a flying fish's second pair). */
const ffishPelvic = (side: number) => finFan(FFISH_WING_CENTRE, FFISH_WING_EDGE)
  .applyMatrix4(pose([side * 0.45, -0.55, -0.1], [0, 0, side * -0.5], [side * 0.32, 0.32, 0.32]))

/** The forked tail, its lower lobe the longer (a flying fish's), standing on the tail's root. */
const ffishTail = () => paintedAt(fin([[0, -0.35], [1.9, -2.5], [2.25, -2.35], [0.9, 0], [1.7, 1.8], [1.35, 1.9], [0, 0.35]], 0.12),
  FFISH_BACK, pose([0, 0, FFISH_TAIL_ROOT + 0.25], [0, Math.PI / 2, 0]))

const ffishDorsal = () => paintedAt(fin([[0, 0], [0.5, 0.85], [1.1, 0.7], [1.3, 0]], 0.08), FFISH_BACK,
  pose([0, 0.7, 0.6], [0, Math.PI / 2, 0]))

/** A big round eye high on the head: a pale ring, a dark pupil looking out and forward. */
const ffishEye = (side: number) => [
  painted(new THREE.SphereGeometry(0.42, 6, 4), FFISH_EYE_RING, [side * 0.52, 0.18, 3.65]),
  painted(new THREE.SphereGeometry(0.27, 5, 3), '#0b0e13', [side * 0.74, 0.2, 3.78]),
]

/**
 * Body, tail, dorsal and pelvic fins and eyes, painted and merged: one draw call where they were eight (36 fish leap in
 * the Ocean's last wave). Only the wing-fins move on their own.
 */
export const FFISH_GEO = sunShaded(mergePainted([
  ffishBody(), ffishTail(), ffishDorsal(), ffishPelvic(1), ffishPelvic(-1), ...ffishEye(1), ...ffishEye(-1),
]))

// Silver with a wet sheen (VISION: flying fish read silver).
const FFISH_RIM = { color: '#f0faff', intensity: 0.65, power: 2.5 }
export const FFISH_MAT = withRim(new THREE.MeshPhongMaterial({
  vertexColors: true,
  specular: '#e0f2ff',
  shininess: 55,
  flatShading: true,
  side: THREE.DoubleSide,
}), FFISH_RIM)
export const FFISH_WING_MAT = withRim(new THREE.MeshPhongMaterial({
  vertexColors: true,
  specular: '#e0f2ff',
  shininess: 40,
  transparent: true,
  opacity: 0.85,
  flatShading: true,
  side: THREE.DoubleSide,
}), FFISH_RIM)

/** A flying-fish shoal waiting under the water (#1614, `ShoalShimmer`): one dark patch over the swell's crests (no z-fight), a unit disc in the xz plane. */
export const SHOAL_SHIMMER_GEO = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2)
export const SHOAL_SHIMMER_MAT = new THREE.MeshBasicMaterial({ color: '#031a20', transparent: true, opacity: 0.75, depthWrite: false })

/** For ShaderWarmup (`warmable.ts`). */
export const OCEAN_ENEMY_WARMUP: readonly Warmable[] = [SHARK_MAT, ...JELLY_CHARGE_MATS, FFISH_MAT, FFISH_WING_MAT, SHOAL_SHIMMER_MAT]
