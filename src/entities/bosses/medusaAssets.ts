import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withEmissivePatch, withRim } from '@/entities/enemies/enemyRim'
import { withPetrify } from '@/effects/petrifyShader'
import { createRng } from '@/utils/rng'
import { MEDUSA_BUST, MEDUSA_DEFEAT } from './medusaMotion'
import type { Warmable } from '@/entities/enemies/warmable'

// ── The Medusa of the Starr (Climbing Gym) ──
// Modelled, with her blessing, on a real person: warm brown skin (darker underneath, lighter where the hall's light
// falls), a bony jaw with a crisp jawline, high cheekbones, a big straight nose with a sharp bridge from the brow and a
// jewel each side of it (lit by her stare, never a target), almond eyes with a sideways, mischievous glance, curly dark hair.
// Realistic, flattering proportions, carved in flat facets like the gym's volumes with her bone structure defined (#930);
// faceted curls, and snakes with ridged spines and skulls.

/** Her own stone (#2326): `xyz` over her crown, where her snakes' light hangs too, `w` how far down from it she has turned. */
export const MEDUSA_STONE = { value: new THREE.Vector4() }
/** Seconds since her defeat: her stone cracks open, then falls (`MEDUSA_DEFEAT.breakS`). */
export const MEDUSA_FALL = { value: 0 }

// The snakes' green light, from over her crown down her face and shoulders, and round her edges; gone where she is stone.
const SNAKE_LIGHT = /* glsl */ `
{
  float crownLit = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(uPetrify.xyz - vPetrifyPos, 0.0)).xyz));
  float edge = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
  totalEmissiveRadiance += vec3(0.25, 1.0, 0.5) * uSnakeLight * (crownLit * crownLit * diffuseColor.rgb + 0.7 * edge * edge * edge);
}
`

// Each shard (an instance, or the piece round `aShard`) draws out from her heart as she cracks, then tumbles and falls.
const FALL = /* glsl */ `
vec3 seed = aShard;
#ifdef USE_INSTANCING
seed += instanceMatrix[3].xyz;
#endif
vec3 dice = fract(sin(seed.yzx * 12.9 + seed.zxy * 78.2) * 437.5);
float t = max(0.0, uFall - ${MEDUSA_DEFEAT.breakS} - 0.25 * dice.x);
float turn = t * (dice.y - 0.5) * 9.0;
mat2 tumble = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
transformed -= aShard;
transformed.yz = tumble * transformed.yz;
transformed.xy = tumble * transformed.xy;
transformed += aShard;
#include <project_vertex>
mvPosition += modelViewMatrix * vec4(seed * (0.05 * min(uFall, ${MEDUSA_DEFEAT.breakS}) + 2.0 * t * dice.z), 0.0);
mvPosition.y -= 1300.0 * t * t;
gl_Position = projectionMatrix * mvPosition;
`

/** A material lit by her snakes (`light` 0..1), turned to stone by `MEDUSA_STONE` and broken up by `MEDUSA_FALL`; `key` is its own face-on lift (`withRim`). */
function medusaMaterial(params: THREE.MeshStandardMaterialParameters, light: number, key = 0): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(params)
  // No rim: it would outlast the stone.
  withRim(material, { intensity: 0, key })
  withPetrify(withEmissivePatch(material, 'medusa', { uSnakeLight: { value: light }, uFall: MEDUSA_FALL }, 'uniform float uSnakeLight;', SNAKE_LIGHT), MEDUSA_STONE, { value: 0 })
  const base = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.vertexShader = 'attribute vec3 aShard;\nuniform float uFall;\n' + shader.vertexShader.replace('#include <project_vertex>', FALL)
  }
  return material
}

/** Unlit light in `color`, unseen until its opacity is raised. */
const glow = (color: string) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
})

/** About how wide a piece of her is as she breaks up, root-local. */
const SHARD = 46
/** Splits non-indexed `g` into the pieces she breaks into: each triangle's `aShard` is the middle of the cell it lies in. */
function sharded(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.attributes.position.array
  const shard = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i++) {
    const tri = i - (i % 9) + (i % 3)
    shard[i] = (Math.floor((pos[tri] + pos[tri + 3] + pos[tri + 6]) / 3 / SHARD) + 0.5) * SHARD
  }
  return g.setAttribute('aShard', new THREE.BufferAttribute(shard, 3))
}

const SKIN_LOW = new THREE.Color('#4f2b19')
const SKIN_HIGH = new THREE.Color('#9b5f3c')
const LIP = '#8a3445'
const BROW = '#1c120e'
const IRIS = '#3d2414'
const GOLD_TRIM = '#ffc845'
const GOWN = '#6a2c91'
const CURLS = ['#140e0b', '#1f1511', '#2b1d16', '#3a281d']

/**
 * `geo` placed by `matrix`, then painted per vertex from deep brown below to a warm highlight on top and on the light
 * side, shadowed where it faces down; `tint` then adjusts a vertex's colour by its position.
 */
function skin(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, tint?: (p: THREE.Vector3, c: THREE.Color) => void): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('uv')
  g.applyMatrix4(matrix)
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const height = Math.min(1, Math.max(0, (pos.getY(i) + 220) / 330))
    const lit = Math.max(0, nor.getY(i)) * 0.25 + Math.max(0, nor.getZ(i)) * 0.15
    c.copy(SKIN_LOW).lerp(SKIN_HIGH, Math.min(1, height * 0.75 + lit))
    c.multiplyScalar(1 - 0.22 * Math.max(0, -nor.getY(i)))
    if (tint) tint(p.fromBufferAttribute(pos, i), c)
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** `geo` (disposed) non-indexed with one normal per face: carved flat, like the gym's holds and volumes. */
function carved(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  return g
}

type V3 = readonly [number, number, number]
const skinBall = ([x, y, z]: V3, [sx, sy, sz]: V3, detail = 1, rotation: V3 = [0, 0, 0]) =>
  skin(carved(new THREE.IcosahedronGeometry(1, detail)), pose([x, y, z], [...rotation], [sx, sy, sz]))

/** A carved limb from `a` to `b` with `sides` faces round it, radius `ra` at `a` tapering to `rb`. */
function limb(a: V3, b: V3, ra: number, rb: number, sides = 7): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const dir = to.clone().sub(from)
  const m = new THREE.Matrix4().compose(
    from.clone().add(to).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
    new THREE.Vector3(1, 1, 1),
  )
  return skin(carved(new THREE.CylinderGeometry(rb, ra, dir.length(), sides, 1)), m)
}

/** A carved bar through `points`, `r` thick, with a knuckle at each bend. */
function bar(points: V3[], r: number): THREE.BufferGeometry[] {
  return points.flatMap((p, k) => (k === 0 ? [] : [limb(points[k - 1], p, r, r, 5), ...(k + 1 < points.length ? [skinBall(p, [r, r, r], 0)] : [])]))
}

/** The point on her shoulders' surface at (x, y), `lift` out of it. */
function onShoulders(x: number, y: number, lift = 0): V3 {
  const { at, radii } = MEDUSA_BUST.shoulders
  const k = 1 - ((x - at[0]) / radii[0]) ** 2 - ((y - at[1]) / radii[1]) ** 2
  return [x, y, at[2] + radii[2] * Math.sqrt(Math.max(0, k)) + lift]
}

/**
 * Her hand gripping, in its own frame: the wrist at the origin, the fingers along +z, the back of the hand +y and her
 * thumb on `thumb`'s side of x. A carved palm, knuckles, fingers that reach on and curl down (−y) over what she grips,
 * the thumb under it and the knob of her wrist bone.
 */
function hand(thumb: number): THREE.BufferGeometry[] {
  const fingers = [-11, -4, 3, 10].flatMap((fx, k) => {
    const reach = k === 0 || k === 3 ? 0.85 : 1
    return bar([[fx, 2, 32], [fx * 1.05, -3, 32 + 15 * reach], [fx * 1.05, -17 * reach, 36 + 18 * reach]], 4.2)
  })
  return [
    skin(carved(new THREE.BoxGeometry(30, 10, 30, 1, 1, 1)), pose([0, 0, 18])),
    ...[-11, -4, 3, 10].map((fx) => skinBall([fx, 3, 32], [5.5, 5, 5.5], 0)),
    ...fingers,
    ...bar([[thumb * 12, -2, 8], [thumb * 19, -8, 26], [thumb * 15, -16, 34]], 5),
    skinBall([-thumb * 13, 4, 0], [5.5, 5.5, 5.5], 0),
  ]
}

function gown(): THREE.BufferGeometry {
  const [x, y, z] = MEDUSA_BUST.gown.at
  const [sx, sy, sz] = MEDUSA_BUST.gown.radii
  return paintedAt(carved(new THREE.IcosahedronGeometry(1, 2)), GOWN, pose([x, y, z], [0, 0, 0], [sx, sy, sz]))
}

const HEAD = MEDUSA_BUST.head
/** Her head's icosphere detail: facets big enough to read as carved planes from the ride, small enough to keep her likeness. */
const HEAD_FACETS = 8
const NOSTRIL = '#2a140c'

/** Her bony landmarks: bumps (+) and hollows (-) of her head's radius, round unit directions from its centre (+z her face). */
const HEAD_RELIEF = [
  ...[-1, 1].flatMap((side) => [
    { at: [side * 0.76, -0.56, 0.38], amount: 0.26, width: 0.24 }, // jaw angles, square and wide
    { at: [side * 0.62, -0.72, 0.52], amount: 0.1, width: 0.2 }, // the jawline between them and the chin
    { at: [side * 0.66, 0.06, 0.74], amount: 0.21, width: 0.16 }, // cheekbones, high and sharp
    { at: [side * 0.58, -0.3, 0.74], amount: -0.15, width: 0.17 }, // the hollows under them
    { at: [side * 0.86, 0.36, 0.34], amount: -0.1, width: 0.22 }, // temples
    { at: [side * 0.32, 0.36, 0.9], amount: 0.15, width: 0.2 }, // brow ridge
    { at: [side * 0.38, 0.12, 0.92], amount: -0.1, width: 0.15 }, // eye sockets
    { at: [side * 0.2, -0.86, 0.48], amount: 0.16, width: 0.14 }, // the corners of a square chin
  ]),
  { at: [0, -0.86, 0.5], amount: 0.42, width: 0.22 }, // chin, jutting forward
].map(({ at, amount, width }) => ({ at: new THREE.Vector3(at[0], at[1], at[2]).normalize(), amount, width2: width * width }))

const _n = new THREE.Vector3()
/** Her head's radius along unit direction `n`, as a factor of the plain ellipsoid's. */
function headRelief(n: THREE.Vector3): number {
  let f = 1
  for (const r of HEAD_RELIEF) f += r.amount * Math.exp(-n.distanceToSquared(r.at) / r.width2)
  return f
}

/** The point on her face in front of (x, y), `lift` out of the skin. */
function onFace(x: number, y: number, lift = 0): [number, number, number] {
  const [cx, cy, cz] = HEAD.at
  const [rx, ry, rz] = HEAD.radii
  _n.set((x - cx) / rx, (y - cy) / ry, 0)
  _n.z = Math.sqrt(Math.max(0, 1 - _n.lengthSq()))
  return [x, y, cz + rz * _n.z * headRelief(_n) + lift]
}

/** A minimum of `a` and `b` rounded over `k`: a crisp but smooth crease where they meet. */
function softMin(a: number, b: number, k: number): number {
  const h = Math.max(0, k - Math.abs(a - b)) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/**
 * Her mandible cut into the sculpted head, in ellipsoid units (`q`, centred, radius 1): below the cheeks the face
 * narrows in straight lines from the jaw angles to the chin (her V seen from the front), and her underside is a plane
 * rising from the chin back to the jaw angle (the jawline seen from the side).
 */
function jaw(q: THREE.Vector3): void {
  const halfWidth = Math.max(0.4, 0.86 + (q.y + 0.4) * (q.y > -0.4 ? 2 : 0.7))
  q.x = Math.sign(q.x) * softMin(Math.abs(q.x), halfWidth, 0.03)
  const underside = -0.6 - Math.max(0, q.z + 0.05) * 1.0
  q.y = -softMin(-q.y, -underside, 0.03)
}

/** Warmth over her cheeks, light on her cheekbones and chin, shadow in her eye sockets and under her cheekbones. */
function faceTint(p: THREE.Vector3, c: THREE.Color): void {
  if (p.z < 20) return
  const x = Math.abs(p.x)
  const cheeks = Math.exp(-((x - 40) ** 2 + (p.y - 22) ** 2) / 420)
  c.setRGB(c.r * (1 + 0.16 * cheeks), c.g * (1 - 0.04 * cheeks), c.b * (1 - 0.1 * cheeks))
  const bone = 0.16 * Math.exp(-((x - 50) ** 2 + (p.y - 40) ** 2) / 180) + 0.18 * Math.exp(-(x ** 2 + (p.y + 38) ** 2) / 300)
  const hollow = 0.18 * Math.exp(-((x - 27) ** 2 + (p.y - 52) ** 2) / 260) + 0.16 * Math.exp(-((x - 36) ** 2 + (p.y - 14) ** 2) / 220)
  c.multiplyScalar(1 + bone - hollow)
}

/** The head ellipsoid sculpted by `HEAD_RELIEF` and its jaw, carved in facets. */
function sculptedHead(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, HEAD_FACETS)
  ico.deleteAttribute('normal')
  ico.deleteAttribute('uv')
  const g = mergeVertices(ico)
  ico.dispose()
  const pos = g.attributes.position
  const [cx, cy, cz] = HEAD.at
  const [rx, ry, rz] = HEAD.radii
  for (let i = 0; i < pos.count; i++) {
    _n.fromBufferAttribute(pos, i).normalize()
    jaw(_n.multiplyScalar(headRelief(_n)))
    pos.setXYZ(i, cx + _n.x * rx, cy + _n.y * ry, cz + _n.z * rz)
  }
  return skin(carved(g), new THREE.Matrix4(), faceTint)
}

/**
 * Down her nose from between the brows: [y, depth out of the face, half-width of its front plane, half-width at the
 * face, how full its sides are]. A sharp, straight bridge rising out of the brow and sloping out to a defined tip,
 * the wings flaring, then the underside back to her upper lip.
 */
const NOSE_STATIONS = [
  [68, 2, 1.5, 7, 0.3],
  [60, 7, 2, 7.5, 0.3],
  [50, 12, 2.5, 8.5, 0.3],
  [40, 17, 3, 9.5, 0.3],
  [30, 22, 3.5, 10.5, 0.3],
  [22, 26.5, 5, 12, 0.35],
  [16, 30, 7.5, 15, 0.45],
  [11, 30, 9, 19, 0.55],
  [6, 25, 8.5, 21, 0.55],
  [2.5, 14, 6, 19, 0.5],
  [0, 3, 3, 11, 0.5],
  [-1, 0, 0.5, 2, 0.5],
] as const
const NOSE_RING = 10

/** The nose lofted through `NOSE_STATIONS`: a flat front, side planes and an underside, set into the face. */
function nose(): THREE.BufferGeometry {
  const positions: number[] = []
  for (const [y, d, wf, wb, full] of NOSE_STATIONS) {
    const face = onFace(0, y)[2]
    const side = wf + (wb - wf) * 0.35
    const ring = [[-wb, -8], [-wb, d * full], [-side, d * 0.75], [-wf, d * 0.95], [-wf * 0.35, d], [wf * 0.35, d], [wf, d * 0.95], [side, d * 0.75], [wb, d * full], [wb, -8]]
    for (const [x, out] of ring) positions.push(x, y, face + out)
  }
  const index: number[] = []
  for (let k = 0; k + 1 < NOSE_STATIONS.length; k++) {
    for (let i = 0; i + 1 < NOSE_RING; i++) {
      const a = k * NOSE_RING + i
      const below = a + NOSE_RING
      index.push(a, below, a + 1, a + 1, below, below + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return skin(g, new THREE.Matrix4())
}

const EYE = { radii: [14, 9.5, 8] as V3, lids: 1.12, upperLid: -0.55, lowerLid: 0.4 }

/**
 * An almond eye, glancing sideways: an eyeball between two lid shells (hemispheres turned about its across axis),
 * whose edges meet in sharp corners at each side; a dark line along the upper lid, the outer corner tilted up.
 */
function almondEye(side: number): THREE.BufferGeometry[] {
  const [ex, ey, ez] = EYE.radii
  const lidRadii: [number, number, number] = [ex * EYE.lids, ey * EYE.lids, ez * EYE.lids]
  const placed = pose([side * 27, 48, onFace(side * 27, 48)[2] - 3.5], [0, side * 0.3, side * 0.1])
  const at = (m: THREE.Matrix4) => m.premultiply(placed)
  const lid = (thetaStart: number, turn: number) =>
    skin(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, thetaStart, Math.PI / 2), at(pose([0, 0, 0], [turn, 0, 0], lidRadii)))
  return [
    paintedAt(new THREE.SphereGeometry(1, 16, 12), '#f3ebe0', at(pose([0, 0, 0], [0, 0, 0], [ex, ey, ez]))),
    paintedAt(new THREE.SphereGeometry(1, 14, 10), IRIS, at(pose([ex * 0.3, 0, ez * 0.9], [0, 0.3, 0], [6.4, 6.4, 2.6]))),
    paintedAt(new THREE.SphereGeometry(1, 8, 6), '#ffffff', at(pose([ex * 0.3 + 2, 2, ez * 0.9 + 2.4], [0, 0, 0], [1.6, 1.6, 0.8]))),
    lid(0, EYE.upperLid),
    lid(Math.PI / 2, EYE.lowerLid),
    paintedAt(new THREE.TorusGeometry(1, 0.05, 4, 24, Math.PI * 0.84), BROW,
      at(pose([0, 0, 0], [Math.PI / 2 + EYE.upperLid, 0, Math.PI * 0.08], lidRadii))),
  ]
}

/** Her stare (#1395): a glow over each iris, lit while her gaze turns the hall to stone (Medusa.tsx), in one draw. */
export const MEDUSA_GAZE_GEO = (() => {
  const [ex, , ez] = EYE.radii
  const eyes = [-1, 1].map((side) => {
    const placed = pose([side * 27, 48, onFace(side * 27, 48)[2] - 3.5], [0, side * 0.3, side * 0.1])
    return new THREE.SphereGeometry(1, 14, 10).applyMatrix4(pose([ex * 0.3, 0, ez * 0.9 + 1.5], [0, 0.3, 0], [8.5, 8.5, 3]).premultiply(placed))
  })
  const g = mergeGeometries(eyes)
  for (const e of eyes) e.dispose()
  return g
})()
export const MEDUSA_GAZE_MAT = glow('#b9ffe4')

/** A brow from her nose's bridge outwards, tapering to its tail. */
function brow(side: number, raise: number, tilt: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(28, 4.5, 5, 6, 1, 1)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = (side * pos.getX(i) + 14) / 28
    pos.setY(i, pos.getY(i) * (1 - 0.6 * t) + Math.sin(t * Math.PI) * 2.5)
  }
  g.computeVertexNormals()
  return painted(g, BROW, [side * 28, 64 + raise, onFace(side * 28, 64 + raise)[2] + 0.5], [0, side * 0.25, side * tilt])
}

/** Root at the star's hub, +z towards the rider: carved bust, collarbones, neck and tendons, head and face (her arms are `MEDUSA_ARM_GEO`). */
export const MEDUSA_BODY_GEO = sharded(mergePainted([
  // Carved shoulders with deltoid caps and collarbones, and a jewel-purple gown with a gold neckline.
  skinBall(MEDUSA_BUST.shoulders.at, MEDUSA_BUST.shoulders.radii, 2),
  ...[-1, 1].flatMap((side) => [
    skinBall([side * 116, -84, -4], [38, 34, 40], 1, [0, 0, side * 0.5]),
    ...bar([8, 34, 62, 92, 112].map((x, k) => onShoulders(side * x, -64 - k * 2 + (k === 0 ? -6 : 0), 1)), 6),
  ]),
  gown(),
  paintedAt(new THREE.TorusGeometry(1, 0.06, 6, 32), GOLD_TRIM, pose([0, -112, 18], [Math.PI / 2 - 0.25, 0, 0], [118, 52, 60])),
  // A little gold star on a chain: the Starr's queen.
  paintedAt(new THREE.TorusGeometry(36, 2.4, 5, 24, Math.PI), GOLD_TRIM, pose([0, -60, 34], [0.35, 0, Math.PI])),
  paintedAt(new THREE.OctahedronGeometry(1, 0), GOLD_TRIM, pose([0, -100, 52], [0, 0, Math.PI / 4], [11, 11, 5])),
  // A carved neck, its tendons standing from behind her jaw to the notch between her collarbones.
  limb([0, -80, -8], [0, -10, -4], 31, 27, 8),
  ...[-1, 1].map((side) => limb([side * 34, -8, 2], [side * 10, -72, 46], 8, 7, 5)),
  sculptedHead(),
  ...[-1, 1].flatMap((side) => [
    skinBall([side * 64, 36, -2], [9, 16, 11], 2),
    paintedAt(new THREE.TorusGeometry(11, 2.2, 6, 16), GOLD_TRIM, pose([side * 67, 12, 2], [0, Math.PI / 2, 0])),
  ]),
  nose(),
  ...[-1, 1].map((side) =>
    paintedAt(new THREE.SphereGeometry(1, 10, 6), NOSTRIL, pose(onFace(side * 7.5, 3.4, 16), [0.9, 0, side * 0.3], [4.8, 2.2, 3.6])),
  ),
  // Almond eyes glancing sideways, one brow up.
  ...[-1, 1].flatMap((side) => [...almondEye(side), brow(side, side > 0 ? 4 : 0, side > 0 ? -0.18 : -0.06)]),
  // A warm, knowing closed smile: a full crescent, a touch higher on her glancing side.
  paintedAt(new THREE.CircleGeometry(1, 20, Math.PI, Math.PI), LIP, pose([2, -5, 55.5], [-0.25, 0, 0.08], [21, 9, 1])),
  paintedAt(new THREE.TorusGeometry(1, 0.14, 6, 20, Math.PI), '#5e1f2d', pose([2, -5, 56], [-0.25, 0, Math.PI + 0.08], [21, 9, 9])),
]))

/**
 * One bone of her arms (#952), drawn instanced over her upper arms and forearms (`medusaMotion.ts` `MEDUSA_ARM`): a
 * carved seven-sided limb from y 0 to 1, radius 1 at its root swelling a little and tapering to 0.75, rounded at both
 * ends so the bones meet in a knuckled elbow. Scaled (radius, length, radius) along the bone.
 */
export const MEDUSA_ARM_GEO = (() => {
  const profile = [[0, -0.22], [0.7, -0.17], [1, 0], [1.06, 0.3], [0.85, 0.8], [0.75, 1], [0.55, 1.12], [0, 1.17]]
  return mergePainted([skin(carved(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 7)), new THREE.Matrix4())])
})()

/**
 * Her hands in their own frame (`hand`), for her sides −x and +x: palm to the wall behind her, fingers up, each thumb
 * points away from her.
 */
export const MEDUSA_HAND_GEOS = [-1, 1].map((side) => mergePainted(hand(-side))) as [THREE.BufferGeometry, THREE.BufferGeometry]

export const MEDUSA_SKIN_MAT = medusaMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }, 0.5, 0.5)

/** Her curls: faceted clusters round the back, top and sides of her head, falling to her shoulders; laid from a fixed seed. */
export const MEDUSA_HAIR_GEO = (() => {
  const rand = createRng(521)
  const parts: THREE.BufferGeometry[] = [paintedAt(new THREE.IcosahedronGeometry(1, 2), CURLS[0], pose([0, 58, -14], [0, 0, 0], [76, 80, 70]))]
  const curl = (x: number, y: number, z: number, r: number) =>
    parts.push(paintedAt(new THREE.IcosahedronGeometry(1, 0), rand.pick(CURLS),
      pose([x, y, z], [rand() * 6, rand() * 6, rand() * 6], [r, r * rand.range(0.8, 1.2), r])))
  const n = 230
  for (let i = 0; i < n; i++) {
    // Fibonacci sphere directions, skipping the face and under the jaw.
    const y = 1 - (2 * (i + 0.5)) / n
    const ring = Math.sqrt(1 - y * y)
    const a = i * 2.39996
    const x = Math.cos(a) * ring
    const z = Math.sin(a) * ring
    if (y < -0.35 || (z > 0.2 && y < 0.5)) continue
    curl(x * 90, 54 + y * 94, -12 + z * 82, rand.range(14, 23))
  }
  // Falling to her shoulders behind the ears.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 16; k++) curl(side * rand.range(76, 102), 34 - k * 8, rand.range(-34, 0) - k, rand.range(16, 24))
  }
  return sharded(mergePainted(parts))
})()

export const MEDUSA_HAIR_MAT = medusaMaterial({ vertexColors: true, roughness: 0.45, flatShading: true, side: THREE.DoubleSide }, 0.3, 0.5)

/** A jewel each side of the bridge of her nose, in one draw; never a target (#1752), they blaze while she stares (Medusa.tsx). */
export const MEDUSA_JEWELS_GEO = (() => {
  const jewels = [-1, 1].map((side) => new THREE.OctahedronGeometry(4.2, 0).translate(...onFace(side * 11.5, 51, 3.5)))
  const g = mergeGeometries(jewels)
  for (const j of jewels) j.dispose()
  return g
})()
export const MEDUSA_JEWEL_MAT = medusaMaterial({
  color: '#7ff6ff', emissive: '#3fe8ff', emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.3, flatShading: true,
}, 0)

/**
 * One vertebra of a snake's body, stretched along y between two points of it (instance colour per snake): a faceted
 * seven-sided segment, narrow at its joints, swelling to a sharp ridge with a knuckle on every other side, so a body
 * reads as a spine.
 */
export const MEDUSA_SNAKE_SEGMENT_GEO = (() => {
  const SIDES = 7
  const profile = [[0, -1], [0.6, -1], [0.88, -0.6], [1.04, -0.12], [1.12, 0], [0.86, 0.16], [0.8, 0.6], [0.6, 1], [0, 1]]
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), SIDES)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) !== 0) continue
    const side = Math.round((Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2)) * SIDES)
    if (side % 2 === 0) pos.setXYZ(i, pos.getX(i) * 1.14, 0, pos.getZ(i) * 1.14)
  }
  return carved(g)
})()
/** Her open snakes' own light, face on: they are what to shoot, the brightest thing on her. */
const SNAKE_KEY = 0.8
export const MEDUSA_SNAKE_MAT = medusaMaterial({ roughness: 0.45 }, 0.4, SNAKE_KEY)
export const MEDUSA_SNAKE_COLORS = ['#2fb36a', '#25a593', '#7cc63a', '#3ec28a'] as const
export const MEDUSA_CROWN_SNAKE_COLOR = '#d8b03a'
/** The snakes of her stare: the pale jade of her eyes' glow (`MEDUSA_GAZE_MAT`). */
export const MEDUSA_STARE_SNAKE_COLOR = '#9fe8c8'
const BONE = '#efe2c2'

/**
 * A snake's skull, +z its snout: a faceted wedge in its own colour, wide at the jaw hinges and narrowing to the snout;
 * bone plates jutting over deep sockets with big yellow slit eyes, a ridge of bone down its crown, a bony lower jaw just
 * open, two fangs and a forked tongue.
 */
function snakeSkull(skinColor: string): THREE.BufferGeometry[] {
  const cranium = new THREE.IcosahedronGeometry(1, 1)
  const pos = cranium.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const front = (pos.getZ(i) + 1) / 2
    pos.setXYZ(i, pos.getX(i) * 15 * (1.05 - 0.45 * front), Math.min(pos.getY(i), 0.7) * 10, pos.getZ(i) * 21)
  }
  return [
    paintedAt(carved(cranium), skinColor, pose([0, 1, 8])),
    paintedAt(carved(new THREE.CylinderGeometry(0.55, 1, 1, 4, 1)), BONE, pose([0, -6, 12], [Math.PI / 2 - 0.12, Math.PI / 4, 0], [11, 24, 4])),
    ...[-1, 1].flatMap((side) => [
      paintedAt(new THREE.SphereGeometry(1, 8, 6), '#120c0a', pose([side * 8.5, 6, 17], [0, 0, 0], [6, 5.5, 4.5])),
      paintedAt(new THREE.SphereGeometry(1, 10, 8), '#ffe23d', pose([side * 9, 6.2, 19], [0, 0, 0], [4.2, 4.2, 3.4])),
      painted(new THREE.BoxGeometry(1.3, 5.6, 1.2), '#141414', [side * 9.6, 6.2, 22.2]),
      painted(carved(new THREE.BoxGeometry(9, 3, 11)), BONE, [side * 8.5, 11, 15], [0.25, side * 0.3, side * -0.35]),
      paintedAt(carved(new THREE.OctahedronGeometry(1, 0)), BONE, pose([side * 12, 0, 6], [0, side * 0.4, 0], [4, 6, 8])),
      painted(new THREE.ConeGeometry(1.7, 9, 5), BONE, [side * 4.2, -5, 25], [Math.PI, 0, 0]),
      painted(new THREE.BoxGeometry(1.6, 1, 9), '#ff5c8a', [side * 2, -3, 32], [0, side * 0.35, 0]),
    ]),
    ...[0, 7, 14].map((z, k) => painted(new THREE.ConeGeometry(2.6 - k * 0.5, 7 - k, 4), BONE, [0, 10, z], [-0.5, 0, 0])),
  ]
}

/** A snake's head about its neck, +z where it looks. */
export const MEDUSA_SNAKE_HEAD_GEO = mergePainted(snakeSkull(MEDUSA_SNAKE_COLORS[0]))

/** The crown snake's head: gold, with a tiny gold crown. */
export const MEDUSA_CROWN_HEAD_GEO = mergePainted([
  ...snakeSkull(MEDUSA_CROWN_SNAKE_COLOR),
  painted(new THREE.CylinderGeometry(9, 8, 5, 10, 1, true), GOLD_TRIM, [0, 14, 4]),
  ...Array.from({ length: 5 }, (_, k) => {
    const a = (k / 5) * Math.PI * 2
    return painted(new THREE.ConeGeometry(2.6, 8, 4), k === 0 ? '#ff4f9a' : GOLD_TRIM, [Math.sin(a) * 8.5, 20, 4 + Math.cos(a) * 8.5])
  }),
])

export const MEDUSA_SNAKE_HEAD_MAT = medusaMaterial({ vertexColors: true, roughness: 0.4 }, 0.4, SNAKE_KEY)

/** A star outline over the Starr's points (unit outer radius, in its xy plane), which glows and turns in her tell. */
export const MEDUSA_STAR_GLOW_GEO = (() => {
  const star = (outer: number, inner: number) => {
    const points: THREE.Vector2[] = []
    for (let k = 0; k < 16; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 8
      const r = k % 2 === 0 ? outer : inner
      points.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)))
    }
    return points
  }
  const shape = new THREE.Shape(star(1.06, 0.3))
  shape.holes.push(new THREE.Path(star(0.86, 0.22).reverse()))
  return new THREE.ShapeGeometry(shape).deleteAttribute('uv')
})()

export const MEDUSA_STAR_GLOW_MAT = glow('#ffd23f')

/** The hub opening in her tell: a violet glow she rises out of. */
export const MEDUSA_HUB_GEO = new THREE.CircleGeometry(1, 32).deleteAttribute('uv')
export const MEDUSA_HUB_MAT = glow('#c46bff')

/** For ShaderWarmup (`warmable.ts`). */
export const MEDUSA_WARMUP: readonly Warmable[] = [
  MEDUSA_SKIN_MAT,
  MEDUSA_HAIR_MAT,
  MEDUSA_JEWEL_MAT,
  MEDUSA_GAZE_MAT,
  MEDUSA_SNAKE_MAT,
  MEDUSA_SNAKE_HEAD_MAT,
  MEDUSA_STAR_GLOW_MAT,
  MEDUSA_HUB_MAT,
]
