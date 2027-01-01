import * as THREE from 'three'
import { mergePainted, painted, paintedAt, paintedPolygon, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { bent, fin, grin, recolor } from './enemyPaint'
import { withEmissivePatch, withRim, withVertexPatch } from './enemyRim'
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

// ── Jellyfish: a lantern bell with soft folds, tentacles that lag (#1861, #2514) ──

/** Its paint is (0, `shade`, 0): the material draws the folds and the scalloped margin. */
const bellLathe = (profile: number[][], shade: number) =>
  painted(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 24), new THREE.Color(0, shade, 0))

/** A ribbon folded onto its centreline, which the vertex shader opens toward the camera. Its paint is (side 0–1, half, width). */
function jellyStrand(a: number, r: number, top: number, length: number, width: number): THREE.BufferGeometry {
  const ribbon = recolor(painted(new THREE.PlaneGeometry(1, length, 1, 8), 0), (x, y, _z, c) => {
    const down = 0.5 - y / length
    c.setRGB(x + 0.5, 0.5, width * Math.min(0.15 + 6 * down, 1.05 - down))
  })
  return bent(ribbon.scale(0, 1, 1), (h) => [r + 0.27 * Math.sin(h * 1.5 + a), 0]).translate(0, top - length / 2, 0).rotateY(-a)
}

/** A square folded into the middle of the bell, opened the same way. Its paint is (across, up, size). */
const jellyLamp = () =>
  recolor(painted(new THREE.PlaneGeometry(1, 1), 0), (x, y, _z, c) => c.setRGB(x + 0.5, y + 0.5, 4.8)).scale(0, 0, 0).translate(0, 1.3, 0)

/**
 * Folding a part onto a line or a point zeroes its normals, and a zero normal is NaN once normalised. Under
 * multisampling a far jelly's sub-pixel strand reads its paint extrapolated past its tip, takes the bell's branch with
 * that NaN, and one NaN pixel blacks the whole frame when the bloom blurs it: the black flashes on level 3's flyover
 * (26 Dec). So every folded vertex gets a real normal, straight up.
 */
function upNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = geo.attributes.normal
  for (let i = 0; i < n.count; i++) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 1e-6) n.setXYZ(i, 0, 1, 0)
  return geo
}

/**
 * The bell, four oral arms, six tentacles and the lamp as one geometry and one single-pass material: one draw call a
 * jellyfish (#937: level3's lines float a dozen or more in view at once). The strands and the lamp blend over the bell.
 */
export const JELLY_GEO = upNormals(mergePainted([
  bellLathe([[0, 1.1], [2.2, 0.35], [3.05, -0.35]], 0.6),
  bellLathe([[0, 3], [0.95, 2.87], [1.8, 2.5], [2.5, 1.85], [2.95, 0.9], [3.05, -0.35]], 1),
  jellyLamp(),
  ...[1, 3, 5, 7].map((i) => jellyStrand(i * Math.PI / 4, 0.5, 0.6, 3.6, 0.9)),
  ...[0, 1, 2, 3, 4, 5].map((i) => jellyStrand(i * Math.PI / 3, 2.5, -0.1, 5.5, 0.32)),
]))

/** The jellies' swim clock (game seconds), set by every live `Jellyfish` each frame: one value for all of them. */
export const JELLY_SWIM = { value: 0 }

const JELLY_SWIM_PARS = /* glsl */ `
uniform float uJellySwim;
varying vec4 vJelly;
`

// The bell pulses (its margin squeezes in, the crown lifts), and each jelly keeps its own phase from where it floats.
// Below the margin the squeeze arrives later the further down it goes and a wave runs down to the tips: the tentacles lag.
// A strand and the lamp open toward the eye, drawn in toward it past the bell's near side at the same size on screen.
const JELLY_SWIM_MOVE = /* glsl */ `
{
  float ph = uJellySwim * 2.4 + modelMatrix[3].x * 0.13;
  float drop = clamp((-0.5 - transformed.y) / 5.5, 0.0, 1.0);
  vJelly = vec4(position, drop);
  float rim = clamp(1.0 - transformed.y / 3.0, 0.0, 1.0);
  float lag = sin(ph - drop * 2.6);
  transformed.xz *= 1.0 - 0.1 * lag * rim;
  transformed.xz += sin(ph * 0.7 - drop * 5.0 + position.xz) * 0.7 * drop * drop;
  transformed.y += lag * (0.15 - 0.15 * rim + 0.35 * drop);
  if (color.b > 0.0) {
    vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed;
    vec3 across = normalize(vec3(eye.z, 0.0, -eye.x));
    float near = min(0.8, (3.8 - 0.1 * color.b) / length(eye));
    transformed += (across * (color.r - 0.5) + normalize(cross(eye, across)) * (color.g - 0.5)) * color.b * (1.0 - near) + eye * near;
  }
}
`

// A lamp in its own colour (#2514): the paint tells the parts apart, `emissive` is the charge (0-1) in the lamp's colour.
const JELLY_GLOW_APPLY = /* glsl */ `{
  float charge = emissive.r;
  vec3 deep = diffuse * diffuse;
  diffuseColor.rgb = deep * 0.35;
  if (vColor.b < 0.001) {
    float face = dot(normal, normalize(vViewPosition));
    float fold = 0.5 + 0.5 * cos(8.0 * atan(vJelly.z, vJelly.x));
    fold *= fold * min(1.0, 0.5 * length(vJelly.xz));
    totalEmissiveRadiance = (mix(deep, diffuse, fold) * vColor.g * (0.35 + 0.45 * charge) + emissive * 0.3 * charge * fold) * uJellyGlow;
    diffuseColor.a = opacity * (1.0 - 0.5 * face * (1.0 - fold)) * smoothstep(-0.15, 0.1, vJelly.y + 0.2 * fold);
  } else {
    normal = normalize(vViewPosition);
    totalEmissiveRadiance = diffuse * (0.5 + 0.5 * charge * (1.0 - vJelly.w));
    diffuseColor.a = vColor.r * (1.0 - vColor.r) * (3.2 - 2.4 * vJelly.w);
    if (vColor.b > 2.0) {
      float r = 2.0 * length(vColor.rg - 0.5) - 0.05 * charge * sin(uJellySwim * 9.0);
      float heart = exp(-r * r * (20.0 - 17.5 * charge)) * smoothstep(1.0, 0.7, r);
      totalEmissiveRadiance = (diffuse * (1.0 - charge * heart) + emissive * heart) * (0.8 + 0.6 * charge * heart);
      diffuseColor.a = heart;
    }
  }
  if (diffuseColor.a < 0.02) discard;
}`

/** Charge the Jelly (#1374): each charge lights the lamp a step further, warmer and wider. `glow` multiplies the bell's light alone: brighter tentacles sweeping past the car read as flicker. */
function jellyMat(color: THREE.ColorRepresentation, charge: number, glow = 1) {
  const rimmed = withRim(
    new THREE.MeshPhongMaterial({ color, emissive: '#ffcf8a', emissiveIntensity: charge / 2, vertexColors: true, transparent: true, opacity: 0.8 }),
    { color, intensity: 0.8, power: 2 },
  )
  const swimming = withVertexPatch(rimmed, 'jelly', { uJellySwim: JELLY_SWIM }, JELLY_SWIM_PARS, JELLY_SWIM_MOVE)
  return withEmissivePatch(swimming, 'jelly', { uJellyGlow: { value: glow } }, `${JELLY_SWIM_PARS}uniform float uJellyGlow;\n`, JELLY_GLOW_APPLY)
}

/** A jelly's material by its charge (0 at rest, 1 and 2 charged), then its colour: made at load, one program for all. */
export const JELLY_CHARGE_MATS = [0, 1, 2].map((charge) => JELLY_COLORS.map((c) => jellyMat(c, charge)))

/** A jelly's hit flash, by its colour (#3268): itself paled and lit up, as the shared flat white blanked 15% of the screen on a swollen bell beside the car. */
export const JELLY_FLASH_MATS = JELLY_COLORS.map((c) => jellyMat(new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.4), 1, 2.4))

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
const ffishMaterial = (look: THREE.MeshPhongMaterialParameters) => withRim(
  new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#e0f2ff', flatShading: true, side: THREE.DoubleSide, ...look }),
  { color: '#f0faff', intensity: 0.65, power: 2.5 },
)
export const FFISH_MAT = ffishMaterial({ shininess: 55 })
export const FFISH_WING_MAT = ffishMaterial({ shininess: 40, transparent: true, opacity: 0.85 })

/** A flying-fish shoal waiting under the water (#1614, `ShoalShimmer`): one dark patch over the swell's crests (no z-fight), a unit disc in the xz plane. */
export const SHOAL_SHIMMER_GEO = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2)
export const SHOAL_SHIMMER_MAT = new THREE.MeshBasicMaterial({ color: '#031a20', transparent: true, opacity: 0.75, depthWrite: false })

/** For ShaderWarmup (`warmable.ts`). */
export const OCEAN_ENEMY_WARMUP: readonly Warmable[] = [SHARK_MAT, ...JELLY_CHARGE_MATS, ...JELLY_FLASH_MATS, FFISH_MAT, FFISH_WING_MAT, SHOAL_SHIMMER_MAT]
