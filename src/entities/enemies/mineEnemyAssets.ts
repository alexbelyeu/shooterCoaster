import * as THREE from 'three'
import { geometryOf, mergePainted, painted, paintedAt, pose, strand, sunShaded } from '@/levels/environments/shared/paintedParts'
import { DARK_LIT, DARKNESS } from '@/track/darkSection.hot'
import { EnemyFleet } from './enemyFleet'
import { withEmissivePatch, withRim } from './enemyRim'
import type { Warmable } from './warmable'
import { cartGeometry } from '@/levels/environments/biomes/mine/mineGeometry'
import {
  BAT_EYE, BAT_FANG, BAT_FUR, BAT_WING, GHOST_FACE, GHOST_GLOW, GHOST_IRON, GHOST_TAIL,
  MINER_BONE, MINER_HAFT, MINER_HELMET, MINER_IRON, MINER_LAMP, MINER_SOCKET,
} from './enemyPalette'

// The Haunted Mine's enemies (briefs in docs/art/ENEMIES.md): the bat (#1184), the ghost lantern (#1338) and the skeleton
// miner (#1339). +z faces the rider, +y is up.
// The mine world's `warmup` lists them (`MINE_ENEMY_WARMUP`), so ShaderWarmup compiles every material here.

/** Live bats one fleet draws at once; any past it draw themselves. */
const FLEET_SIZE = 64
/** Live ghost lanterns one fleet draws at once. */
const GHOST_FLEET_SIZE = 32

/** The wings start outside this |x|: the body (radius 0.95) stays put while they flap. */
const SHOULDER_X = 0.97
/** A GLSL float. A method called on a constant object's field would keep the whole object in the build (#3328). */
const f = (n: number) => n.toFixed(1)
/** The shoulder and wrist joints (right wing; the left mirrors it) the flap turns the wing about. */
const SHOULDER = { x: 1.0, y: 0.3 } as const
const WRIST = { x: 3.0, y: 1.4 } as const

/** The right wing's membrane: a fan whose points each go further round its centre than the last, so it never folds. */
const WING_RIM: [number, number][] = [
  [SHOULDER.x, SHOULDER.y], [WRIST.x, WRIST.y], [5.8, 0.6], [4.9, -1.0], [4.0, -0.55], [2.9, -1.4], [1.9, -0.75], [1.0, -1.1],
]
const WING_CENTRE: [number, number] = [2.9, 0.1]

function membrane(): THREE.BufferGeometry {
  const pos: number[] = []
  for (let i = 0; i < WING_RIM.length; i++) {
    const a = WING_RIM[i]
    const b = WING_RIM[(i + 1) % WING_RIM.length]
    pos.push(...WING_CENTRE, 0, ...b, 0, ...a, 0)
  }
  return geometryOf({ position: pos })
}

/** A thin bone from `a` to `b` in the wing's plane, mirrored by `side`: the arm's leading edge, dark against the lit membrane. */
function bone(side: number, a: readonly [number, number], b: readonly [number, number], thick: number): THREE.BufferGeometry {
  const [ax, bx] = [a[0] * side, b[0] * side]
  const len = Math.hypot(bx - ax, b[1] - a[1])
  return painted(new THREE.BoxGeometry(len, thick, thick), BAT_FUR, [(ax + bx) / 2, (a[1] + b[1]) / 2, 0.05], [0, 0, Math.atan2(b[1] - a[1], bx - ax)])
}

/** One wing: the glowing membrane and its dark leading edge, mirrored for the left (`side` -1). */
export function batWing(side: number): THREE.BufferGeometry[] {
  return [
    paintedAt(membrane(), BAT_WING, pose([0, 0, 0], [0, 0, 0], [side, 1, 1])),
    bone(side, [SHOULDER.x, SHOULDER.y], [WRIST.x, WRIST.y], 0.24),
    bone(side, [WRIST.x, WRIST.y], WING_RIM[2], 0.18),
  ]
}

/** The bat: a round plum body and head, tall ears, big glowing eyes, two fangs, wings out. */
export const BAT_GEO = sunShaded(mergePainted([
  painted(new THREE.CapsuleGeometry(0.95, 1.3, 3, 8), BAT_FUR, [0, -0.3, 0]),
  painted(new THREE.SphereGeometry(0.85, 10, 8), BAT_FUR, [0, 1.45, 0.3]),
  ...[1, -1].map((s) => painted(new THREE.ConeGeometry(0.34, 1.1, 5), BAT_FUR, [0.45 * s, 2.4, 0.15], [0, 0, -0.3 * s])),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.36, 6, 4), BAT_EYE, [0.38 * s, 1.62, 0.98])),
  ...[1, -1].map((s) => painted(new THREE.ConeGeometry(0.08, 0.32, 4), BAT_FANG, [0.16 * s, 1.0, 1.0], [Math.PI, 0, 0])),
  ...batWing(1),
  ...batWing(-1),
]))

// The fur is dark (no channel above ~0.07 linear), the membranes and eyes saturated embers: a red vertex colour drops its lit
// diffuse and glows unlit, the wings at about their own colour so their shape holds against the lit rock (#2324), the
// paler eyes at 2x for the bloom to take (VISION "Readable in the dark"). A sleeper's folded wings are banked low (`vBatWing`).
const BAT_GLOW_APPLY = /* glsl */ `{
  float glow = smoothstep(0.4, 0.7, vColor.r - max(vColor.g, vColor.b));
  diffuseColor.rgb *= 1.0 - glow;
  totalEmissiveRadiance += vColor.rgb * glow * mix(1.0, 2.0, smoothstep(0.15, 0.3, vColor.g)) * max(vBatWing, vEchoEye);
}`

/** Game seconds, which the bats flap on: each bat sets it as it moves (`Bat.tsx`). */
export const BAT_TIME = { value: 0 }

// Each bat flaps on its own phase, from where it is (its instance's place in the fleet, or its own mesh's): the arm
// about the shoulder, the hand lagging about the wrist so the wing whips. One drawn mirrored (`Bat.tsx`: a roosting bat,
// the model symmetric, so only the sign shows) holds its wings folded down its body instead, still.
// `batShare` is the share of the picture a square model unit of it takes: a near bat tucks its wings by it, and is drawn (never
// hit) no larger than a tenth of the picture (#3362).
// Its numbers sit in the GLSL, not in constants, to keep the world's chunk inside its budget.
// Echo (#1410): `vEcho` is the fleet's `instanceEcho` (0..1, how strongly a ring has outlined it; -1 for a bat from no wave
// in the dark, which the dark never hides) and, off the fleet, -1. `vEchoEye` marks its eyes: the glow at the head's height.
const BAT_WING_VERTEX = /* glsl */ `
#ifdef USE_INSTANCING
  mat4 batSeat = instanceMatrix;
  vEcho = instanceEcho;
#else
  mat4 batSeat = modelMatrix;
  vEcho = -1.0;
#endif
vEchoEye = step(1.3, position.y) * step(abs(position.x), 0.8);
bool batFolded = determinant(mat3(batSeat)) < 0.0;
vBatWing = batFolded ? 0.15 : 1.0;
float batAway = max(1.0, -(viewMatrix * batSeat[3]).z);
float batShare = dot(batSeat[1].xyz, batSeat[1].xyz) * projectionMatrix[0][0] * projectionMatrix[1][1] / (4.0 * batAway * batAway);
#ifdef BAT_POSED
  batShare = 0.0001;
#endif
float batTuck = batFolded ? 1.0 : smoothstep(0.0018, 0.0042, batShare);
if (abs(transformed.x) > ${SHOULDER_X.toFixed(2)} && transformed.y < 1.7) {
  float side = sign(transformed.x);
  vec2 shoulder = vec2(side * ${f(SHOULDER.x)}, ${f(SHOULDER.y)});
  vec2 q = transformed.xy;
  float beat = uBatTime * 15.0 + dot(batSeat[3].xyz, vec3(0.031, 0.017, 0.023));
  if (abs(q.x) > ${f(WRIST.x)}) {
    vec2 wrist = vec2(side * ${f(WRIST.x)}, ${f(WRIST.y)});
    float h = side * 0.55 * sin(beat - 0.9) * (1.0 - batTuck);
    q = wrist + mat2(cos(h), sin(h), -sin(h), cos(h)) * (q - wrist);
  }
  float a = side * mix(0.75 * sin(beat), -1.25, batTuck);
  q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (q - shoulder);
  transformed.z += abs(q.x) * 0.35 * batTuck;
  q *= mix(vec2(1.0), vec2(0.3, 0.55), batTuck);
  transformed.xy = shoulder + q;
}
transformed *= min(1.0, sqrt(0.0055 / batShare));
`

// In a dark section (`DARKNESS`) an unpinged echo bat is its eyes and a smoulder of its wings: its lit body fades out, unless the dark is lit (`DARK_LIT`, the Day Shift). Outlined, it
// shows whole with a cyan fresnel edge and a faint cyan fill.
const BAT_ECHO_FRAGMENT = /* glsl */ `{
  outgoingLight = mix(outgoingLight, totalEmissiveRadiance * max(vEchoEye, 0.4), uEchoDark * (1.0 - uEchoLit) * (1.0 - abs(vEcho)) * 0.94);
  float echoNdV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += vec3(0.3, 0.95, 1.0) * max(vEcho, 0.0) * (2.4 * pow(1.0 - echoNdV, 1.6) + 0.12);
}
#include <opaque_fragment>`

const BAT_VARYINGS = '#include <common>\nvarying float vEcho, vEchoEye, vBatWing;\n'

/** Flaps the bat's wings on `BAT_TIME` and hides it in the dark till an echo shows it; every material built the same way shares one program. */
function withBatWings<T extends THREE.Material>(material: T): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uBatTime = BAT_TIME
    shader.uniforms.uEchoDark = DARKNESS
    shader.uniforms.uEchoLit = DARK_LIT
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `${BAT_VARYINGS}uniform float uBatTime;\n#ifdef USE_INSTANCING\nattribute float instanceEcho;\n#endif`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BAT_WING_VERTEX}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${BAT_VARYINGS}uniform float uEchoDark, uEchoLit;`)
      .replace('#include <opaque_fragment>', BAT_ECHO_FRAGMENT)
  }
  material.customProgramCacheKey = () => `${baseKey}-bat-wing`
  return material
}

/** Plum fur between ember wings under a warm rim: the bat reads by its lit wings, its edge and its eyes. */
export const BAT_MAT = withBatWings(withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.8,
  flatShading: true,
  side: THREE.DoubleSide,
}), { color: '#ff8a4a', intensity: 0.9, power: 2.2 }), 'bat-glow', {}, '', BAT_GLOW_APPLY))

/** Every live bat in one draw call: a swarm puts 20 on screen. */
export const BAT_FLEET = new EnemyFleet(BAT_GEO, BAT_MAT, FLEET_SIZE, {
  name: 'instanceEcho', itemSize: 1, write: (echo, i, bat) => echo.setX(i, bat.userData.echo ?? 0),
})

/** The lantern's six panes and posts: a hexagon turned so a flat pane, the one with the face, is to the rider. */
const HEX_TURN = Math.PI / 6
/** The glass's mean radius and the front pane's distance from the axis (the hexagon's apothem). */
const GLASS_R = 0.975
const PANE_Z = GLASS_R * Math.cos(HEX_TURN)

const hexPart = (geo: THREE.BufferGeometry, color: string, y: number) => painted(geo, color, [0, y, 0], [0, HEX_TURN, 0])
const facePart = (geo: THREE.BufferGeometry, x: number, y: number, rotZ = 0, scale: [number, number, number] = [1, 1, 1]) =>
  paintedAt(geo, GHOST_FACE, pose([x, y, PANE_Z + 0.03], [0, 0, rotZ], scale))

/**
 * The ghost lantern (brief: docs/art/ENEMIES.md, #1338): a miner's lantern, its dark iron base, cap, posts, vented roof and
 * handle round six panes of glass full of the cold green flame's glow, a sad face (raised brows, a frown) on the front
 * pane, and a green wisp trailing under it where a lantern would hang from a hook. Its flame is `GHOST_FLAME_GEO`.
 */
export const GHOST_GEO = sunShaded(mergePainted([
  hexPart(new THREE.CylinderGeometry(1.2, 1.05, 0.35, 6), GHOST_IRON, -1.28),
  hexPart(new THREE.CylinderGeometry(0.95, 1.0, 2.2, 6), GHOST_GLOW, 0),
  hexPart(new THREE.CylinderGeometry(1.05, 1.2, 0.3, 6), GHOST_IRON, 1.25),
  hexPart(new THREE.CylinderGeometry(0.35, 1.0, 0.6, 6, 1, true), GHOST_IRON, 1.7),
  ...Array.from({ length: 6 }, (_, k) => {
    const a = HEX_TURN + (k * Math.PI) / 3
    return painted(new THREE.BoxGeometry(0.14, 2.3, 0.14), GHOST_IRON, [Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0], [0, a, 0])
  }),
  painted(new THREE.TorusGeometry(0.5, 0.07, 4, 10, Math.PI), GHOST_IRON, [0, 2.0, 0]),
  painted(new THREE.ConeGeometry(0.62, 1.2, 6), GHOST_TAIL, [0, -2.05, 0], [Math.PI, HEX_TURN, 0]),
  ...[1, -1].map((s) => facePart(new THREE.SphereGeometry(0.16, 6, 4), 0.33 * s, 0.2, 0, [1, 1.35, 0.35])),
  ...[1, -1].map((s) => facePart(new THREE.BoxGeometry(0.36, 0.08, 0.05), 0.33 * s, 0.55, -0.42 * s)),
  facePart(new THREE.TorusGeometry(0.22, 0.05, 3, 8, Math.PI), 0, -0.55),
]))

/** The flame, from its root in the roof's vent: a round heart and a short tongue, inside the handle's arc. */
export const GHOST_FLAME_GEO = mergePainted([
  painted(new THREE.SphereGeometry(0.4, 8, 6), GHOST_GLOW, [0, 0.3, 0]),
  painted(new THREE.ConeGeometry(0.4, 1.0, 8, 1, true), GHOST_GLOW, [0, 0.8, 0]),
])
/** Where the flame's root sits in the lantern: the vent. */
export const GHOST_FLAME_ROOT: [number, number, number] = [0, 1.9, 0]

// The glass and the wisp are a saturated green (green well over red and blue): it drops its lit diffuse and burns at
// 1.5x, unlit, for the bloom, so a ghost reads the same lantern-lit or in the blackout's dark (it is its own light).
const GHOST_GLOW_APPLY = /* glsl */ `{
  float glow = smoothstep(0.2, 0.4, vColor.g - max(vColor.r, vColor.b));
  diffuseColor.rgb *= 1.0 - glow;
  totalEmissiveRadiance += vColor.rgb * glow * 1.5;
}`

/** Dark iron under a cold green rim round the glowing glass. */
export const GHOST_MAT = withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.6,
  metalness: 0.3,
  flatShading: true,
}), { color: GHOST_GLOW, intensity: 0.9, power: 2.2 }), 'ghost-glow', {}, '', GHOST_GLOW_APPLY)

/** The flame, unlit. */
export const GHOST_FLAME_MAT = new THREE.MeshBasicMaterial({ color: GHOST_GLOW, side: THREE.DoubleSide })

/** Every live ghost lantern in one draw call, and every flame in another. */
export const GHOST_FLEET = new EnemyFleet(GHOST_GEO, GHOST_MAT, GHOST_FLEET_SIZE)
export const GHOST_FLAME_FLEET = new EnemyFleet(GHOST_FLAME_GEO, GHOST_FLAME_MAT, GHOST_FLEET_SIZE)

// The skeleton miner (#1339), in world units (no scale): its origin is the cart's foot on the rail, +z the way the rider
// sees it. Four parts, each its own fleet, so the cart, the skull and the pick arm move apart: the cart along its rail,
// the skeleton turned to the rider, the skull and the arm (pivoting at the neck and the right shoulder) posed by the race.

/** Live skeleton miners one fleet draws at once. */
const MINER_FLEET_SIZE = 12
/** Where the neck and the right shoulder sit over the rail: the skull's and the pick arm's pivots. */
export const MINER_NECK: [number, number, number] = [0, 27.5, 0]
export const MINER_SHOULDER: [number, number, number] = [5.6, 25.6, 0]

/** A bone (or a haft) from `a` to `b`, `r` thick, knobbed at the far end. */
function limb(a: [number, number, number], b: [number, number, number], r: number, color: string): THREE.BufferGeometry[] {
  return [
    strand(new THREE.Vector3(...a), new THREE.Vector3(...b), r, color, 6, 1, false),
    painted(new THREE.SphereGeometry(r * 1.5, 6, 4), color, b),
  ]
}

/** The ore cart it rides, empty (`cartGeometry`, the slice's carts on their side rails). */
export const MINER_CART_GEO = sunShaded(cartGeometry(false))

/**
 * The skeleton (brief: docs/art/ENEMIES.md): a toy skeleton sat in the cart, bone white, its pelvis in the tub, a spine
 * and four ribs, its shoulders, its left arm on the cart's rim; the skull and the pick arm are their own parts.
 */
export const MINER_BODY_GEO = sunShaded(mergePainted([
  painted(new THREE.BoxGeometry(8, 3, 5), MINER_BONE, [0, 15, 0]),
  painted(new THREE.CylinderGeometry(0.9, 0.9, 11, 6), MINER_BONE, [0, 20.5, -1]),
  ...[0, 1, 2, 3].map((k) => painted(new THREE.TorusGeometry(4.4 - k * 0.45, 0.6, 4, 12), MINER_BONE, [0, 18.6 + k * 2, 0.2], [Math.PI / 2, 0, 0])),
  painted(new THREE.BoxGeometry(1.2, 7, 1), MINER_BONE, [0, 21.6, 4]),
  painted(new THREE.BoxGeometry(12, 1.6, 1.8), MINER_BONE, [0, MINER_SHOULDER[1], -0.5]),
  ...limb([-5.6, 25.6, 0], [-7.4, 19, 2.5], 0.8, MINER_BONE),
  ...limb([-7.4, 19, 2.5], [-7.2, 16.6, 8.5], 0.7, MINER_BONE),
]))

/**
 * Its skull under a miner's helmet, from the neck: round, two dark sockets and a nose, a grinning jaw; the battered
 * helmet's dome and brim; and the headlamp on its front, the warm yellow that reads against the dark rock (lit by the
 * material whatever the cave's light, #1410's dark zone included).
 */
export const MINER_HEAD_GEO = sunShaded(mergePainted([
  painted(new THREE.CylinderGeometry(0.8, 0.8, 2, 6), MINER_BONE, [0, 0.5, 0]),
  painted(new THREE.SphereGeometry(3.6, 10, 8), MINER_BONE, [0, 4, 0.3]),
  painted(new THREE.BoxGeometry(4.6, 1.6, 3.4), MINER_BONE, [0, 1.6, 1.5]),
  ...[1, -1].map((s) => paintedAt(new THREE.SphereGeometry(1.05, 6, 4), MINER_SOCKET, pose([1.35 * s, 4.1, 3.35], [0, 0, 0], [1, 1.2, 0.5]))),
  painted(new THREE.ConeGeometry(0.55, 1.1, 3), MINER_SOCKET, [0, 2.8, 3.75], [Math.PI, 0, 0]),
  ...[-1.2, 0, 1.2].map((x) => painted(new THREE.BoxGeometry(0.25, 0.9, 0.3), MINER_SOCKET, [x, 1.6, 3.2])),
  painted(new THREE.SphereGeometry(4.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), MINER_HELMET, [0, 5.4, 0.2]),
  painted(new THREE.CylinderGeometry(5.4, 5.4, 0.5, 14), MINER_HELMET, [0, 5.4, 0.4]),
  painted(new THREE.CylinderGeometry(1.5, 1.7, 1.4, 10), MINER_IRON, [0, 7.4, 3.7], [Math.PI / 2, 0, 0]),
  painted(new THREE.CircleGeometry(1.3, 10), MINER_LAMP, [0, 7.4, 4.45]),
]))

/**
 * The right arm and its pick, hanging from the shoulder: upper arm down, forearm forward, the timber haft upright in
 * the fist and the iron head across its top. The race turns it about x (`minerRace.hot.ts` `pickSwing`): raised back over
 * the shoulder (the tell) and swung at the car.
 */
export const MINER_ARM_GEO = sunShaded(mergePainted([
  ...limb([0, 0, 0], [1, -6, 0.5], 0.8, MINER_BONE),
  ...limb([1, -6, 0.5], [1.2, -5.4, 6], 0.7, MINER_BONE),
  painted(new THREE.CylinderGeometry(0.55, 0.55, 15, 6), MINER_HAFT, [1.2, -1.4, 6]),
  painted(new THREE.BoxGeometry(1.4, 1.6, 12), MINER_IRON, [1.2, 6, 5.5], [0.2, 0, 0]),
  painted(new THREE.ConeGeometry(0.8, 3, 4), MINER_IRON, [1.2, 6.4, 12.6], [Math.PI / 2 - 0.3, 0, 0]),
  painted(new THREE.ConeGeometry(0.8, 2.4, 4), MINER_IRON, [1.2, 5.2, -1.4], [-Math.PI / 2 - 0.3, 0, 0]),
]))

// The headlamp is a saturated warm yellow (red and green well over blue): it drops its lit diffuse and burns at 2x,
// unlit, for the bloom, so the lamp reads the same in the lanterns' light or the dark zone's black.
const MINER_LAMP_APPLY = /* glsl */ `{
  float lamp = smoothstep(0.35, 0.5, min(vColor.r, vColor.g) - vColor.b);
  diffuseColor.rgb *= 1.0 - lamp;
  totalEmissiveRadiance += vColor.rgb * lamp * 2.0;
}`

/** Bone and rust under a warm lamp-yellow rim, the headlamp burning. */
export const MINER_MAT = withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.75,
  metalness: 0.1,
  flatShading: true,
}), { color: MINER_LAMP, intensity: 0.7, power: 2.4 }), 'miner-lamp', {}, '', MINER_LAMP_APPLY)

/** Every live miner's cart, skeleton, skull and pick arm: four draw calls in all. */
export const MINER_CART_FLEET = new EnemyFleet(MINER_CART_GEO, MINER_MAT, MINER_FLEET_SIZE)
export const MINER_BODY_FLEET = new EnemyFleet(MINER_BODY_GEO, MINER_MAT, MINER_FLEET_SIZE)
export const MINER_HEAD_FLEET = new EnemyFleet(MINER_HEAD_GEO, MINER_MAT, MINER_FLEET_SIZE)
export const MINER_ARM_FLEET = new EnemyFleet(MINER_ARM_GEO, MINER_MAT, MINER_FLEET_SIZE)

export const MINE_ENEMY_WARMUP: readonly Warmable[] = [
  BAT_MAT, BAT_FLEET, GHOST_MAT, GHOST_FLEET, GHOST_FLAME_MAT, GHOST_FLAME_FLEET,
  MINER_MAT, MINER_CART_FLEET, MINER_BODY_FLEET, MINER_HEAD_FLEET, MINER_ARM_FLEET,
]
