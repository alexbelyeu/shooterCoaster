import * as THREE from 'three'
import { geometryOf, mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import { wingTagged } from './enemyPaint'
import { BIRD_MOON, withEmissivePatch, withRim, withVertexPatch } from './enemyRim'
import { CROW_BODY as CROW_BODY_HEX, CROW_SHEEN as CROW_SHEEN_HEX, TOUCAN_BODY as TOUCAN_BODY_HEX, TOUCAN_BIB, TOUCAN_BILL, TOUCAN_TIP, SKUA_BODY as SKUA_BODY_HEX, SKUA_FLASH as SKUA_FLASH_HEX, SKUA_BILL } from './enemyPalette'
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'
import type { Warmable } from './warmable'

// ── Crow: merged feathers (body, beak, feet, tail fan, wings) + eyes ─
// Brief: docs/art/ENEMIES.md (#462). Local axes: +z beak, +y up, +x right wing.

const CROW_BODY = new THREE.Color(CROW_BODY_HEX)
const CROW_SHEEN = new THREE.Color(CROW_SHEEN_HEX)
const CROW_TIP = new THREE.Color('#0b0a0f')
const CROW_BEAK = '#e8862a'
const _feather = new THREE.Color()

/** Wing-top sheen fading to black at `t` (0 at the shoulder, 1 at the tip). */
function crowSheen(t: number): THREE.Color {
  return _feather.copy(CROW_SHEEN).lerp(CROW_TIP, Math.min(1, Math.max(0, t)) ** 1.3)
}

/** A flat plate `thick` deep in y from any simple polygon `outline` of [x, z] corners (notches and fingers too). */
function featherPlate(
  outline: readonly (readonly [number, number])[],
  thick: number,
  top: (x: number, z: number) => THREE.Color,
  under: THREE.Color,
): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const h = thick / 2
  const at = ([i, up]: Corner) => new THREE.Vector3(outline[i][0], up ? h : -h, outline[i][1])
  // Wound to face `outward`: triangulateShape's winding depends on the outline's.
  const tri = (a: Corner, b: Corner, c: Corner, outward: THREE.Vector3) => {
    const pa = at(a)
    const n = at(b).sub(pa).cross(at(c).sub(pa))
    for (const k of n.dot(outward) >= 0 ? [a, b, c] : [a, c, b]) {
      const [x, z] = outline[k[0]]
      pos.push(x, k[1] ? h : -h, z)
      const colour = k[1] ? top(x, z) : under
      col.push(colour.r, colour.g, colour.b)
    }
  }
  const up = new THREE.Vector3(0, 1, 0)
  const down = new THREE.Vector3(0, -1, 0)
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
    tri([a, true], [b, true], [c, true], up)
    tri([a, false], [b, false], [c, false], down)
  }
  let area = 0
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length]
    area += x0 * z1 - x1 * z0
  })
  const turn = Math.sign(area)
  outline.forEach(([x0, z0], i) => {
    const j = (i + 1) % outline.length
    const [x1, z1] = outline[j]
    const out = new THREE.Vector3((z1 - z0) * turn, 0, -(x1 - x0) * turn)
    tri([i, true], [j, true], [j, false], out)
    tri([i, true], [j, false], [i, false], out)
  })
  const g = geometryOf({ position: pos, color: col })
  g.computeVertexNormals()
  return g
}
type Corner = [index: number, top: boolean]

// Body and head in one lathe, (radius, z) from the tail to the forehead: a tapered wedge with a raven's head.
const CROW_BODY_PROFILE = [
  [0, -3.2], [0.7, -2.6], [1.3, -1.4], [1.8, 0], [1.85, 1.2], [1.45, 2.6],
  [1.15, 3.4], [1.3, 4.2], [1.1, 5], [0.55, 5.6], [0, 5.8],
].map(([r, z]) => new THREE.Vector2(r, z))

/** Right shoulder pivot and the wrist's x offset from it (the left wing mirrors x). */
const CROW_SHOULDER: [number, number, number] = [1.3, 0.55, 0.7]
const CROW_ELBOW_X = 5
const CROW_SPAN = CROW_ELBOW_X + 6.7

// Arm: broad, its trailing edge scalloped by the secondaries; [x, z] from the shoulder.
const CROW_ARM: [number, number][] = [
  [0, 1.5], [2.4, 1.75], [5, 1.35], [5, -1.6], [4.3, -2.3], [3.6, -1.95], [2.8, -2.45],
  [2, -2.05], [1.2, -2.45], [0.3, -2], [0, -1.4],
]
// Hand: four splayed primaries, a raven's fingered tip; [x, z] from the wrist, tucked under the arm so the bent wrist shows no gap.
const CROW_HAND: [number, number][] = [
  [-0.3, 1.35], [2.6, 1.2], [4.9, 0.6], [6.7, -0.1], [5.6, -0.45], [6.3, -1], [5.1, -1.05],
  [5.5, -1.75], [4.3, -1.6], [4.4, -2.3], [3.2, -1.9], [1.6, -1.9], [-0.3, -1.6],
]
// Tail fan: a raven's wedge, the middle feather longest, notched between feathers; [x, z] from the rump.
const CROW_TAIL: [number, number][] = [
  [0.45, 0.3],
  ...Array.from({ length: 9 }, (_, k): [number, number] => {
    const i = 4 - k
    const a = i * 0.1375
    const r = i % 2 === 0 ? 3.8 - Math.abs(a) * 1.2 : 3.2 - Math.abs(a)
    return [Math.sin(a) * r, -Math.cos(a) * r]
  }),
  [-0.45, 0.3],
]

/** A wing hinged at the crow's shoulder and wrist, so the one flap shader moves it. */
interface BirdWing {
  arm: [number, number][]
  hand: [number, number][]
  /** The top's colour at `t` along the span (0 at the shoulder, 1 at the crow's tip). */
  top: (t: number) => THREE.Color
  under: THREE.Color
  /** Plates through both faces of the hand, `[x, z]` from the wrist (the skua's flash). */
  patches?: { outline: [number, number][]; colour: THREE.Color }[]
}

const CROW_WING: BirdWing = { arm: CROW_ARM, hand: CROW_HAND, top: crowSheen, under: CROW_BODY }

function birdWing(side: 1 | -1, wing: BirdWing = CROW_WING): THREE.BufferGeometry[] {
  const [sx, sy, sz] = CROW_SHOULDER
  const mirror = (o: [number, number][]) => o.map(([x, z]) => [side * x, z] as const)
  const arm = featherPlate(mirror(wing.arm), 0.3, (x) => wing.top(Math.abs(x) / CROW_SPAN), wing.under)
  const hands = [
    featherPlate(mirror(wing.hand), 0.18, (x) => wing.top((CROW_ELBOW_X + Math.abs(x)) / CROW_SPAN), wing.under),
    ...(wing.patches ?? []).map(({ outline, colour }) => featherPlate(mirror(outline), 0.26, () => colour, colour)),
  ]
  return [
    wingTagged(arm.translate(side * sx, sy, sz), side),
    ...hands.map((hand) => wingTagged(hand.translate(side * (sx + CROW_ELBOW_X), sy, sz), side * 2)),
  ]
}

export const CROW_GEO = mergePainted([
  painted(new THREE.LatheGeometry(CROW_BODY_PROFILE, 8), CROW_BODY, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.85]),
  // Beak: a hooked upper mandible over a shorter lower one.
  painted(new THREE.ConeGeometry(0.55, 2.4, 4), CROW_BEAK, [0, 0.35, 6.6], [Math.PI / 2 + 0.12, 0, 0]),
  painted(new THREE.ConeGeometry(0.22, 0.75, 4), CROW_BEAK, [0, 0.05, 7.6], [Math.PI + 0.35, 0, 0]),
  painted(new THREE.ConeGeometry(0.4, 1.8, 4), CROW_BEAK, [0, -0.2, 6.3], [Math.PI / 2 + 0.25, 0, 0]),
  // Feet tucked under the belly, toes back.
  ...[1, -1].map((side) =>
    painted(new THREE.ConeGeometry(0.28, 1.2, 4), CROW_BEAK, [side * 0.55, -1.35, -1.6], [-Math.PI / 2, 0, 0])),
  featherPlate(CROW_TAIL, 0.18, (_x, z) => crowSheen(0.25 - z / 5), CROW_BODY).rotateX(0.1).translate(0, 0.15, -2.4),
].map((g) => wingTagged(g, 0)).concat(birdWing(1), birdWing(-1)))

// Eyes: a gold iris, a black pupil and a white glint each; unlit, so they read in any light.
export const CROW_EYES_GEO = mergePainted([1, -1].flatMap((side) => {
  const eye = new THREE.Vector3(side * 1.05, 0.5, 4.6)
  const on = (dir: [number, number, number], r: number): [number, number, number] =>
    eye.clone().addScaledVector(new THREE.Vector3(side * dir[0], dir[1], dir[2]).normalize(), r).toArray()
  return [
    painted(new THREE.SphereGeometry(0.36, 6, 4), new THREE.Color('#ffd166').multiplyScalar(1.6), eye.toArray()),
    painted(new THREE.SphereGeometry(0.2, 5, 3), '#050406', on([0.8, 0.15, 0.55], 0.24)),
    painted(new THREE.SphereGeometry(0.09, 4, 2), new THREE.Color(3, 3, 3), on([0.6, 0.6, 0.55], 0.36)),
  ]
}))

const CROW_WING_PARS = /* glsl */ `
attribute float aWing;
#ifdef USE_INSTANCING
attribute vec2 instanceFlap;
#define uWingFlap instanceFlap
#else
uniform vec2 uWingFlap;
#endif
`

// Hand about the wrist, then the whole wing about the shoulder; flat shading
// takes normals from screen derivatives, so only positions move.
const CROW_WING_FLAP = /* glsl */ `
{
  float side = sign(aWing);
  if (side != 0.0) {
    vec3 shoulder = vec3(side * ${CROW_SHOULDER[0].toFixed(2)}, ${CROW_SHOULDER[1].toFixed(2)}, ${CROW_SHOULDER[2].toFixed(2)});
    vec3 q = transformed - shoulder;
    if (abs(aWing) > 1.5) {
      vec2 elbow = vec2(side * ${CROW_ELBOW_X.toFixed(1)}, 0.0);
      float b = -side * uWingFlap.y;
      q.xy = elbow + mat2(cos(b), sin(b), -sin(b), cos(b)) * (q.xy - elbow);
    }
    float a = -side * uWingFlap.x;
    q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy;
    transformed = shoulder + q;
  }
}
`

/** Wing angles (arm, hand; radians, + = down): a quick downstroke, and the hand lagging so the wrist bends. */
export function birdWingPose(phase: number, out: THREE.Vector2): THREE.Vector2 {
  const p = phase + 0.5 * Math.sin(phase)
  return out.set(0.05 + 0.6 * Math.sin(p), 0.5 * Math.sin(p - 0.9))
}

/** Flaps `material`'s bird wings (crow, toucan and skua) by `flap`; every material built the same way shares one program. */
const withCrowWings = <T extends THREE.Material>(material: T, flap: { value: THREE.Vector2 }): T =>
  withVertexPatch(material, 'crow-wing', { uWingFlap: flap }, CROW_WING_PARS, CROW_WING_FLAP)

// Violet-black on the pale sky + a blue-grey rim sheen so crows
// also read against the hazy horizon and the red mesas.
export const CROW_RIM = { color: '#a8bce0', intensity: 0.4, power: 3.5 }

/** Moonlit feathers (#3074): a flock flying in takes all of the light (from `far` units), a crow beside the car only `near` of it, or it would pass for a dove. */
export const FEATHER_MOON = { colour: new THREE.Color('#bcc6ea'), wash: 0.2, own: 0.75, under: 0.55, near: 0.45, far: 1200 }

/** Bounced daylight on a dark bird's shaded feathers (#3271): `wash` over them all, and `own` of their own colour. */
export interface FeatherShade { wash: THREE.Color; own: number }

/** Blue-black: a crow's paint is too dark for any share of it to show, so the wash carries it. */
export const CROW_SHADE: FeatherShade = { wash: new THREE.Color('#2a344e'), own: 0.4 }
/** Brown under level 4's blue light, which leaves a brown feather black. */
export const SKUA_SHADE: FeatherShade = { wash: new THREE.Color('#1c120b'), own: 1.7 }
const NO_SHADE: FeatherShade = { wash: new THREE.Color(0), own: 0 }

/** The shade lift is whole within `near` units and gone by `far`, where a dark bird stands out best; a plane turned from the bounce takes `under` of it. */
export const FEATHER_DAY = { near: 250, far: 900, under: 0.3 }

const FEATHER_LIGHT_PARS = /* glsl */ `
uniform float uBirdMoon;
uniform vec3 uMoonWash;
uniform vec3 uShadeWash;
uniform float uShadeOwn;
`
const FEATHER_LIGHT_APPLY = /* glsl */ `
{
  float moonUp = 0.5 + 0.5 * dot(normal, viewMatrix[1].xyz);
  float moonFar = smoothstep(0.0, ${FEATHER_MOON.far.toFixed(1)}, length(vViewPosition));
  // Clamped: a vertex colour can land just below 0 at a triangle's edge, and its root would be NaN by day too.
  vec3 feather = clamp(diffuseColor.rgb, 0.0, 1.0);
  vec3 moonlit = uMoonWash + ${FEATHER_MOON.own.toFixed(2)} * sqrt(feather) * (1.0 - 0.5 * feather);
  totalEmissiveRadiance += moonlit * (uBirdMoon * mix(${FEATHER_MOON.under.toFixed(2)}, 1.0, moonUp) * mix(${FEATHER_MOON.near.toFixed(2)}, 1.0, moonFar));
  // By day only: the moon is 0.
  float shade = step(uBirdMoon, 0.0) * (1.0 - smoothstep(${FEATHER_DAY.near.toFixed(1)}, ${FEATHER_DAY.far.toFixed(1)}, length(vViewPosition)));
  // Off to one side, or a body seen from below is all one tone.
  float bounce = smoothstep(0.1, 0.9, 0.5 + 0.5 * dot(normal, normalize(viewMatrix[1].xyz + vec3(0.9, 0.0, 0.3))));
  totalEmissiveRadiance += (uShadeWash + uShadeOwn * feather * (1.0 - 0.8 * feather)) * (shade * mix(${FEATHER_DAY.under.toFixed(2)}, 1.0, bounce));
}
`

/** One bird's feathers (crow, toucan or skua), flapping by `flap` (arm, hand radians) and lifted by day by `shade`; every instance shares one program. */
export function createBirdFeatherMaterial(flap: { value: THREE.Vector2 }, shade = NO_SHADE): THREE.MeshPhysicalMaterial {
  return withCrowWings(withEmissivePatch(withRim(new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.1,
    roughness: 0.7,
    iridescence: 0.3,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [200, 400],
    flatShading: true,
  }), CROW_RIM), 'feather-light', {
    uBirdMoon: BIRD_MOON,
    uMoonWash: { value: FEATHER_MOON.colour.clone().multiplyScalar(FEATHER_MOON.wash) },
    uShadeWash: { value: shade.wash },
    uShadeOwn: { value: shade.own },
  }, FEATHER_LIGHT_PARS, FEATHER_LIGHT_APPLY), flap)
}

/** For ShaderWarmup: the birds build their own. */
export const BIRD_FEATHER_MAT = createBirdFeatherMaterial({ value: new THREE.Vector2() })

export const BIRD_EYE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })

// ── Toucan: the crow's wings and flap on a chunkier body, a yellow bib and a big orange bill ─
// Brief: docs/art/ENEMIES.md (#870). Same axes as the crow; it flaps with the crow's feather material and flinch, so
// it adds no program.

const TOUCAN_BODY = new THREE.Color(TOUCAN_BODY_HEX)

// Body and head, (radius, z) from the tail to the bill's root: rounder and shorter-necked than the raven.
const TOUCAN_BODY_PROFILE = [
  [0, -3], [0.9, -2.4], [1.6, -1.2], [2, 0], [2, 1.3], [1.75, 2.6],
  [1.55, 3.5], [1.6, 4.3], [1.3, 5], [0.7, 5.4], [0, 5.5],
].map(([r, z]) => new THREE.Vector2(r, z))

/** The bill: a frustum from the head and a cone tip on its end, tall and narrow, drooping by `DROOP` radians. */
const TOUCAN_BILL_LEN = 4.4
const TOUCAN_TIP_LEN = 1.3
const TOUCAN_BILL_DROOP = 0.1
const TOUCAN_BILL_MID_Z = 5 + TOUCAN_BILL_LEN / 2
/** From the frustum's centre to the tip's, along the bill (a hair short, so the tip seats on the frustum's end). */
const TOUCAN_TIP_OFFSET = (TOUCAN_BILL_LEN + TOUCAN_TIP_LEN) / 2 - 0.02

export const TOUCAN_GEO = mergePainted([
  painted(new THREE.LatheGeometry(TOUCAN_BODY_PROFILE, 8), TOUCAN_BODY, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.9]),
  // Bib: the throat and chest, below and ahead of the wings.
  painted(new THREE.SphereGeometry(1, 8, 6), TOUCAN_BIB, [0, -0.4, 4], [0, 0, 0], [1.6, 1.4, 1.5]),
  // Bill: an orange frustum and a red tip, drooping a little.
  painted(
    new THREE.CylinderGeometry(0.42, 1, TOUCAN_BILL_LEN, 8),
    TOUCAN_BILL,
    [0, 0.35, TOUCAN_BILL_MID_Z], [Math.PI / 2 + TOUCAN_BILL_DROOP, 0, 0], [0.62, 1, 1.25],
  ),
  painted(
    new THREE.ConeGeometry(0.42, TOUCAN_TIP_LEN, 8),
    TOUCAN_TIP,
    [0, 0.35 - TOUCAN_TIP_OFFSET * Math.sin(TOUCAN_BILL_DROOP), TOUCAN_BILL_MID_Z + TOUCAN_TIP_OFFSET * Math.cos(TOUCAN_BILL_DROOP)], [Math.PI / 2 + TOUCAN_BILL_DROOP, 0, 0], [0.62, 1, 1.25],
  ),
  // Red under the tail, and the feet tucked back.
  painted(new THREE.ConeGeometry(0.6, 1.4, 5), TOUCAN_TIP, [0, -1, -2.2], [-Math.PI / 2 - 0.3, 0, 0]),
  ...[1, -1].map((side) =>
    painted(new THREE.ConeGeometry(0.28, 1.2, 4), '#5a6a9a', [side * 0.6, -1.5, -1.4], [-Math.PI / 2, 0, 0])),
  featherPlate(CROW_TAIL, 0.18, () => TOUCAN_BODY, TOUCAN_BODY).rotateX(0.1).translate(0, 0.15, -2.2),
].map((g) => wingTagged(g, 0)).concat(birdWing(1), birdWing(-1)))

// Eyes: a sky-blue skin patch round a dark pupil and a glint; unlit, like the crow's.
export const TOUCAN_EYES_GEO = mergePainted([1, -1].flatMap((side) => {
  const eye = new THREE.Vector3(side * 1.3, 0.55, 4.3)
  const on = (dir: [number, number, number], r: number): [number, number, number] =>
    eye.clone().addScaledVector(new THREE.Vector3(side * dir[0], dir[1], dir[2]).normalize(), r).toArray()
  return [
    painted(new THREE.SphereGeometry(0.5, 8, 5), new THREE.Color('#6fd0ff').multiplyScalar(1.3), eye.toArray(), [0, 0, 0], [0.6, 1, 1]),
    painted(new THREE.SphereGeometry(0.22, 5, 3), '#050406', on([1, 0.1, 0.3], 0.26)),
    painted(new THREE.SphereGeometry(0.09, 4, 2), new THREE.Color(3, 3, 3), on([0.8, 0.6, 0.4], 0.36)),
  ]
}))

// ── Skua: a stocky brown gull on the crow's shoulders, with pointed hands and a pale flash on each ─
// Brief: docs/art/ENEMIES.md (#1060). The crow's flap and program; its own outlines, so it is not a recoloured crow.

const SKUA_BODY = new THREE.Color(SKUA_BODY_HEX)
const SKUA_DARK = new THREE.Color('#2c1c13')
const SKUA_FLASH = new THREE.Color(SKUA_FLASH_HEX)

function skuaTop(t: number): THREE.Color {
  return _feather.copy(SKUA_BODY).lerp(SKUA_DARK, Math.min(1, Math.max(0, t)) ** 1.5)
}

// (radius, z) from the tail to the forehead: a gull's barrel, deep-chested and short-necked.
const SKUA_BODY_PROFILE = [
  [0, -2.8], [1, -2.2], [1.8, -1], [2.2, 0.4], [2.15, 1.7], [1.75, 2.9],
  [1.5, 3.6], [1.55, 4.3], [1.25, 5], [0.65, 5.4], [0, 5.5],
].map(([r, z]) => new THREE.Vector2(r, z))

// Arm: a straight trailing edge, not the raven's scallops; [x, z] from the shoulder.
const SKUA_ARM: [number, number][] = [
  [0, 1.6], [2.4, 1.85], [5, 1.45], [5, -1.7], [3.8, -2.1], [2.4, -2.25], [1, -2.2], [0, -1.5],
]
// Hand: swept back to one point, no fingers; [x, z] from the wrist.
const SKUA_HAND: [number, number][] = [
  [-0.3, 1.35], [2.4, 1.25], [4.6, 0.7], [6.2, -0.25], [7.3, -1.35], [6, -1.2], [5.1, -1.65],
  [4, -1.8], [2.6, -2], [1.2, -1.9], [-0.3, -1.6],
]
// The flash across the base of the primaries.
const SKUA_FLASH_BAR: [number, number][] = [[1.5, 1.05], [3.3, 0.9], [3.8, -1.6], [2, -1.8]]

// Tail: short and rounded, the middle feather longest; [x, z] from the rump.
const SKUA_TAIL: [number, number][] = [
  [0.6, 0.3],
  ...Array.from({ length: 7 }, (_, k): [number, number] => {
    const a = (3 - k) * 0.17
    const r = k === 3 ? 2.9 : 2.4 - Math.abs(a) * 0.4
    return [Math.sin(a) * r, -Math.cos(a) * r]
  }),
  [-0.6, 0.3],
]

const SKUA_WING: BirdWing = {
  arm: SKUA_ARM, hand: SKUA_HAND, top: skuaTop, under: SKUA_BODY,
  patches: [{ outline: SKUA_FLASH_BAR, colour: SKUA_FLASH }],
}

export const SKUA_GEO = mergePainted([
  painted(new THREE.LatheGeometry(SKUA_BODY_PROFILE, 8), SKUA_BODY, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.9]),
  // Dark cap.
  painted(new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), SKUA_DARK, [0, 0.2, 4.4], [0.15, 0, 0], [1.45, 1.2, 1.25]),
  // Bill: stout, the upper mandible hooked over the lower.
  painted(new THREE.ConeGeometry(0.6, 2, 5), SKUA_BILL, [0, 0.3, 6.2], [Math.PI / 2 + 0.06, 0, 0]),
  painted(new THREE.ConeGeometry(0.28, 0.8, 4), SKUA_BILL, [0, 0.05, 7.05], [Math.PI + 0.5, 0, 0]),
  painted(new THREE.ConeGeometry(0.45, 1.5, 4), SKUA_BILL, [0, -0.25, 5.95], [Math.PI / 2 + 0.22, 0, 0]),
  ...[1, -1].map((side) =>
    painted(new THREE.ConeGeometry(0.3, 1.3, 4), SKUA_BILL, [side * 0.6, -1.5, -1.5], [-Math.PI / 2, 0, 0])),
  featherPlate(SKUA_TAIL, 0.2, (_x, z) => skuaTop(0.4 - z / 4), SKUA_BODY).rotateX(0.08).translate(0, 0.2, -2.2),
].map((g) => wingTagged(g, 0)).concat(birdWing(1, SKUA_WING), birdWing(-1, SKUA_WING)))

// Eyes: a pale ring round a dark pupil, so they read on the brown; unlit, like the crow's.
export const SKUA_EYES_GEO = mergePainted([1, -1].flatMap((side) => {
  const eye = new THREE.Vector3(side * 1.25, 0.45, 4.6)
  const on = (dir: [number, number, number], r: number): [number, number, number] =>
    eye.clone().addScaledVector(new THREE.Vector3(side * dir[0], dir[1], dir[2]).normalize(), r).toArray()
  return [
    painted(new THREE.SphereGeometry(0.4, 6, 4), new THREE.Color('#d9c7a2').multiplyScalar(1.2), eye.toArray(), [0, 0, 0], [0.6, 1, 1]),
    painted(new THREE.SphereGeometry(0.24, 5, 3), '#050406', on([1, 0.1, 0.3], 0.2)),
    painted(new THREE.SphereGeometry(0.08, 4, 2), new THREE.Color(3, 3, 3), on([0.8, 0.6, 0.4], 0.32)),
  ]
}))

/** The crow's hit flinch: wings snapped up (arm, hand; radians, + = down). */
export const CROW_FLINCH_POSE = new THREE.Vector2(-1.15, -0.5)
export const CROW_FLINCH_MAT = withCrowWings(ENEMY_HIT_FLASH_MAT.clone(), { value: CROW_FLINCH_POSE })

/** For ShaderWarmup (`warmable.ts`). */
export const BIRD_WARMUP: readonly Warmable[] = [BIRD_FEATHER_MAT, BIRD_EYE_MAT, CROW_FLINCH_MAT]
