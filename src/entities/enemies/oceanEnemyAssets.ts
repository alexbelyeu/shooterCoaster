import * as THREE from 'three'
import { mergePainted, painted, paintedAt, placedParts, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { fin, grin, recolor } from './enemyPaint'
import { withEmissivePatch, withRim } from './enemyRim'
import { SHARK_TOP as SHARK_TOP_HEX, SHARK_BELLY as SHARK_BELLY_HEX, JELLY_COLORS, FFISH_BODY, FFISH_BELLY } from './enemyPalette'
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

/** A closed mesh from hand-placed `vertices` and triangle `indices`. */
function makeWingGeo(
  vertices: number[][],
  indices: number[],
): THREE.BufferGeometry {
  const pos = new Float32Array(vertices.length * 3)
  for (let i = 0; i < vertices.length; i++) {
    pos[i * 3] = vertices[i][0]
    pos[i * 3 + 1] = vertices[i][1]
    pos[i * 3 + 2] = vertices[i][2]
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// ── Jellyfish: bell + glowing core ───────────────────────────────
const JELLY_TENTACLES = 5
/**
 * The glowing core, the bell and five hanging tentacles as one geometry and one single-pass material: one draw call
 * a jellyfish (#937: level3's lines float a dozen or more in view at once). The core comes first, so it draws under
 * the bell; it is painted black and the material lights it itself, opaque (`JELLY_CORE_APPLY`).
 */
export const JELLY_GEO = mergePainted([
  painted(new THREE.SphereGeometry(1.5, 6, 6), 0, [0, 1, 0]),
  painted(placedParts([
    [new THREE.SphereGeometry(3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0, 0]],
    ...Array.from({ length: JELLY_TENTACLES }, (_, i): [THREE.BufferGeometry, Vec3] => {
      const a = (i / JELLY_TENTACLES) * Math.PI * 2
      return [new THREE.CylinderGeometry(0.15, 0.08, 5, 4), [Math.cos(a) * 1.8, -3, Math.sin(a) * 1.8]]
    }),
  ]), '#fff'),
])
const JELLY_CORE_APPLY = /* glsl */ `{
  float core = step(vColor.g, 0.5);
  diffuseColor = mix(diffuseColor, vec4(diffuse, 1.0), core);
  totalEmissiveRadiance += diffuse * 1.5 * core;
}`

/** Charge the Jelly (#1374): each charge glows the whole jelly a step brighter cyan-white and makes it less see-through. */
const JELLY_CHARGE_GLOW = '#bff8ff'
const JELLY_CHARGE_LOOK = [
  { glow: 0, opacity: 0.5 },
  { glow: 0.45, opacity: 0.65 },
  { glow: 1, opacity: 0.8 },
] as const

function jellyMat(c: string, glow: number, opacity: number) {
  return withEmissivePatch(withRim(
    new THREE.MeshPhongMaterial({
      color: c, emissive: JELLY_CHARGE_GLOW, emissiveIntensity: glow, vertexColors: true, transparent: true, opacity,
      flatShading: true, side: THREE.DoubleSide, forceSinglePass: true,
    }),
    { color: c, intensity: 0.8, power: 2 },
  ), 'jelly-core', {}, '', JELLY_CORE_APPLY)
}

/** A jelly's material by its charge (0 at rest, 1 and 2 charged), then its colour: made at load, one program for all. */
export const JELLY_CHARGE_MATS = JELLY_CHARGE_LOOK.map(({ glow, opacity }) => JELLY_COLORS.map((c) => jellyMat(c, glow, opacity)))
export const JELLY_MATS = JELLY_CHARGE_MATS[0]
export const JELLY_COLOR_COUNT = JELLY_COLORS.length

// ── Flying Fish: one painted body, two wing-fins ─────────────────

// Body: LatheGeometry — sleek laterally-compressed fish shape
const ffishBodyProfile = [
  new THREE.Vector2(0, 0),
  new THREE.Vector2(0.6, 0.3),
  new THREE.Vector2(1.2, 1),
  new THREE.Vector2(1.5, 2),
  new THREE.Vector2(1.4, 3),
  new THREE.Vector2(1.1, 4),
  new THREE.Vector2(0.6, 4.8),
  new THREE.Vector2(0.2, 5.3),
  new THREE.Vector2(0, 5.5),
]
const ffishBody = () => new THREE.LatheGeometry(ffishBodyProfile, 8)

// Wing-fins: swept-back translucent gliding surfaces
export const FFISH_WING_GEO = makeWingGeo(
  [
    // top
    [0, 0.08, 1],     // 0: leading edge at body
    [4, 0.08, 0.3],   // 1: mid
    [5.5, 0.05, -0.2],// 2: tip
    [2, 0.08, -0.8],  // 3: trailing mid
    [0, 0.08, -0.5],  // 4: trailing at body
    // bottom
    [0, -0.08, 1],    // 5
    [4, -0.08, 0.3],  // 6
    [5.5, -0.05, -0.2],// 7
    [2, -0.08, -0.8], // 8
    [0, -0.08, -0.5], // 9
  ],
  [
    // top face
    0, 1, 2, 0, 2, 3, 0, 3, 4,
    // bottom face
    5, 7, 6, 5, 8, 7, 5, 9, 8,
    // edges
    0, 5, 6, 0, 6, 1, 1, 6, 7, 1, 7, 2,
    2, 7, 8, 2, 8, 3, 3, 8, 9, 3, 9, 4,
    0, 4, 9, 0, 9, 5,
  ],
)

// Tail: forked (two lobes)
const ffishTailUpper = () => makeWingGeo(
  [
    [0, 0, 0],      [0, 1.5, -1.8],  [0, 0.3, -1],
    [0.08, 0, 0],   [0.08, 1.5, -1.8], [0.08, 0.3, -1],
  ],
  [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 2, 1, 4, 2, 4, 5, 0, 2, 5, 0, 5, 3],
)
const ffishTailLower = () => makeWingGeo(
  [
    [0, 0, 0],       [0, -1.2, -1.5],  [0, -0.2, -0.8],
    [0.08, 0, 0],    [0.08, -1.2, -1.5], [0.08, -0.2, -0.8],
  ],
  [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 2, 1, 4, 2, 4, 5, 0, 2, 5, 0, 5, 3],
)

// Dorsal fin — small triangular
const ffishDorsal = () => makeWingGeo(
  [
    [0, 0, 0.5],    [0, 1, -0.2],   [0, 0, -0.5],
    [0.06, 0, 0.5], [0.06, 1, -0.2], [0.06, 0, -0.5],
  ],
  [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 2, 1, 4, 2, 4, 5, 0, 2, 5, 0, 5, 3],
)

/**
 * Body, belly, dorsal fin, forked tail and eyes, placed as their meshes were in the fish's group and painted: one draw
 * call where they were eight (36 fish leap in the Ocean's last wave). Only the wing-fins move on their own.
 */
export const FFISH_GEO = mergePainted([
  paintedAt(ffishBody(), FFISH_BODY, pose([0, 0, -1], [Math.PI / 2, 0, 0], [1, 1, 0.7])),
  paintedAt(ffishBody(), FFISH_BELLY, pose([0, -0.4, -1], [Math.PI / 2, 0, 0], [0.8, 0.8, 0.4])),
  painted(ffishDorsal(), '#6a9cc0', [0, 1.2, 0]),
  painted(ffishTailUpper(), '#6a98c0', [0, 0, -3]),
  painted(ffishTailLower(), '#6a98c0', [0, 0, -3]),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.3, 6, 6), '#111111', [s * 0.6, 0.4, 2])),
])

// Silver-blue with a wet sheen (VISION: flying fish read silver).
const FFISH_RIM = { color: '#f0faff', intensity: 0.65, power: 2.5 }
export const FFISH_MAT = withRim(new THREE.MeshPhongMaterial({
  vertexColors: true,
  specular: '#e0f2ff',
  shininess: 55,
  flatShading: true,
}), FFISH_RIM)
export const FFISH_WING_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#9cc4e4',
  specular: '#e0f2ff',
  shininess: 40,
  transparent: true,
  opacity: 0.75,
  flatShading: true,
  side: THREE.DoubleSide,
}), FFISH_RIM)

/** For ShaderWarmup (`warmable.ts`). */
/**
 * A flying fish waiting in its shoal under the water (#1614): a dark patch on the surface, soft-edged, flecked with silver
 * glints that flicker cell by cell in world space, so neighbours' patches merge into one shimmer. A unit disc in the xz plane.
 */
export const SHOAL_SHIMMER_GEO = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
export const SHOAL_SHIMMER_MAT = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
  vertexShader: /* glsl */ `
    #include <fog_pars_vertex>
    varying vec2 vUv;
    varying vec2 vWorld;
    void main() {
      vUv = uv;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xz;
      vec4 mvPosition = viewMatrix * world;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    #include <fog_pars_fragment>
    uniform float uTime;
    varying vec2 vUv;
    varying vec2 vWorld;
    void main() {
      float r = length(vUv * 2.0 - 1.0);
      float body = 1.0 - smoothstep(0.3, 1.0, r);
      vec2 cell = floor(vWorld * 0.22);
      float h = fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(uTime * 7.0) * 0.731) * 43758.5453);
      float fleck = step(0.9, h) * step(r, 0.8);
      gl_FragColor = vec4(mix(vec3(0.02, 0.1, 0.14), vec3(0.88, 0.94, 0.98), fleck), body * 0.62 + fleck * 0.35);
      #include <fog_fragment>
    }
  `,
  transparent: true,
  depthWrite: false,
  fog: true,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
})

export const OCEAN_ENEMY_WARMUP: readonly Warmable[] = [SHARK_MAT, ...JELLY_CHARGE_MATS, FFISH_MAT, FFISH_WING_MAT, SHOAL_SHIMMER_MAT]
