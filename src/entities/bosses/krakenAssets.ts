import * as THREE from 'three'
import { mergePainted, painted, paintedAt } from '@/levels/environments/shared/paintedParts'
import { withRim, type RimUniforms } from '@/entities/enemies/enemyRim'
import { KRAKEN_HEAD } from './bossBodies'
import type { Warmable } from '@/entities/enemies/warmable'

// ── The Kraken (Ocean) ──

// Dark wet teal on top (the brief's #184a5a) reads dark against the sea; a salmon sucker side faces the rider and
// the coral pads are the brightest thing on it, where it is shot.
const KRAKEN_TEAL = '#184a5a'
const KRAKEN_SUN = '#22606e'
const KRAKEN_DARK = '#0b2631'
const KRAKEN_UNDERSIDE = '#e7a898'
const KRAKEN_SUCKER = '#ffb3a0'
const PAD_CORAL = '#ff7a5c'

const _paint = new THREE.Color()

/** One tapered segment: base at y 0, height 1, radius 1 (instance scale: radius, length, radius); its −x side faces the rider. */
function tentacleSegmentGeo(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.86, 1, 1, 14, 1, true).translate(0, 0.5, 0)
  const top = new THREE.Color(KRAKEN_TEAL)
  const back = new THREE.Color(KRAKEN_DARK)
  const under = new THREE.Color(KRAKEN_UNDERSIDE)
  const skin = (x: number, _y: number, z: number) => {
    const side = -x / Math.hypot(x, z)
    return _paint.lerpColors(back, top, THREE.MathUtils.smoothstep(side, -0.9, 0)).lerp(under, THREE.MathUtils.smoothstep(side, 0.55, 0.85))
  }
  const sucker = (y: number, z: number) => painted(new THREE.SphereGeometry(0.24, 8, 4), KRAKEN_SUCKER, [-0.88, y, z])
  return mergePainted([painted(body, skin), sucker(0.2, 0.24), sucker(0.5, -0.24), sucker(0.8, 0.24)])
}

export const KRAKEN_SEGMENT_GEO = tentacleSegmentGeo()

/** The skin alive, glossy, and beaten: gone dull, so it stops mirroring the sky, which made it look see-through (#3207). */
const SKIN_ALIVE = { roughness: 0.22, rim: 0.7 } as const
const SKIN_BEATEN = { roughness: 0.85, rim: 0.2 } as const

/** Glossy: the specular and a pale rim pick out the wet dark skin against the sea. */
export const KRAKEN_SKIN_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: SKIN_ALIVE.roughness, metalness: 0.15, flatShading: true, emissive: '#031419' }),
  { color: '#9ff2ff', intensity: SKIN_ALIVE.rim, power: 3 },
)

/** Sets the shared skin alive or beaten; a new Kraken sets it back. */
export function setKrakenBeaten(beaten: boolean): void {
  const skin = beaten ? SKIN_BEATEN : SKIN_ALIVE
  KRAKEN_SKIN_MAT.roughness = skin.roughness
  ;(KRAKEN_SKIN_MAT.userData.rim as RimUniforms).uRimIntensity.value = skin.rim
}

/** The skin's light from the camera (`withRim`'s `key`): off above the sea; under it, where the sun can't reach the belly (#2123). */
export const KRAKEN_SKIN_KEY = (KRAKEN_SKIN_MAT.userData.rim as RimUniforms).uKey

/** Sucker pad facing −x: a salmon rim around a glowing coral cup. */
export const KRAKEN_PAD_GEO = mergePainted([
  painted(new THREE.TorusGeometry(25, 8, 8, 22), KRAKEN_SUCKER, [0, 0, 0], [0, Math.PI / 2, 0]),
  painted(new THREE.CylinderGeometry(23, 20, 7, 22), PAD_CORAL, [-1, 0, 0], [0, 0, Math.PI / 2]),
  painted(new THREE.SphereGeometry(10, 10, 6), '#fff0ea', [-5, 0, 0]),
])

export const KRAKEN_PAD_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#ff5a3c', emissiveIntensity: 1.1 }),
  { color: '#ffe2d8', intensity: 0.9, power: 2 },
)

function paintHead(sun: THREE.Color, skin: THREE.Color, blotch: THREE.Color) {
  return (x: number, y: number, z: number) => {
    const n = Math.sin(x * 0.028) * Math.sin(y * 0.034 + 1) * Math.sin(z * 0.03 + 2)
    return n > 0.3 ? blotch : _paint.lerpColors(skin, sun, THREE.MathUtils.smoothstep(y, 0.2 * KRAKEN_HEAD.ry, 1.3 * KRAKEN_HEAD.ry))
  }
}

/**
 * A low dome with a mantle swelling up behind it, +z towards the rider; the eye sits in a dark socket under a heavy brow.
 * Underneath, a pale belly closes it.
 */
function headGeo(): THREE.BufferGeometry {
  const { rx, ry, rz, eyeRadius, eyeUp, eyeOut } = KRAKEN_HEAD
  const paint = paintHead(new THREE.Color(KRAKEN_SUN), new THREE.Color(KRAKEN_TEAL), new THREE.Color(KRAKEN_DARK))
  const dome = new THREE.SphereGeometry(1, 34, 18, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(rx, ry, rz)
  const mantle = new THREE.SphereGeometry(1, 26, 16)
    .scale(rx * 0.62, ry * 0.95, rz * 0.72)
    .rotateX(-0.45)
    .translate(0, ry * 0.5, -rz * 0.3)
  // The belly closes the dome's open bottom (its rim at y −0.37 ry), flatter than the dome.
  const belly = painted(new THREE.SphereGeometry(1, 26, 5, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38).scale(rx, ry * 0.7, rz), KRAKEN_UNDERSIDE, [0, -ry * 0.11, 0])
  const socket = painted(new THREE.TorusGeometry(eyeRadius * 1.02, 9, 8, 24), KRAKEN_DARK, [0, eyeUp, eyeOut - 10])
  const brow = painted(new THREE.TorusGeometry(eyeRadius * 1.15, 15, 8, 22, Math.PI), KRAKEN_DARK, [0, eyeUp + 8, eyeOut - 12], [-0.3, 0, 0])
  return mergePainted([painted(dome, paint), painted(mantle, paint), belly, socket, brow])
}

export const KRAKEN_HEAD_GEO = headGeo()

/** One arm lying out along `turn` radians round from +z: a curled, drooping cone, teal on top and salmon (suckers) under. */
function arm(turn: number, len: number): THREE.BufferGeometry {
  const curl = len * 0.35 * Math.sign(turn)
  const droop = len * 0.15
  const cone = new THREE.ConeGeometry(30, len, 7, 6, true).translate(0, len / 2, 0).rotateZ(-Math.PI / 2)
  const pos = cone.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) / len
    pos.setY(i, pos.getY(i) - droop * t * t)
    pos.setZ(i, pos.getZ(i) + curl * t * t)
  }
  const top = new THREE.Color(KRAKEN_TEAL)
  const under = new THREE.Color(KRAKEN_UNDERSIDE)
  const at = new THREE.Matrix4().makeRotationY(turn - Math.PI / 2).setPosition(Math.sin(turn) * 40, 0, Math.cos(turn) * 40)
  return paintedAt(cone, (x, y) => (y < -droop * (x / len) ** 2 ? under : top), at)
}

/**
 * Eight arms spread flat from under the eye, +z towards the rider, never straight at it (#2123). Laid level just under
 * the sea whatever the head's tilt, so from under the sea they lead the rider's eye to it and from above they lurk.
 */
export const KRAKEN_ARMS_GEO = mergePainted(
  [[0.3, 300], [0.5, 340], [0.72, 320], [0.92, 280]].flatMap(([k, len]) => [arm(Math.PI * k, len), arm(-Math.PI * k, len)]),
)

const EYE_R = KRAKEN_HEAD.eyeRadius
/** A cap of a sphere `r` round the eye's centre, `theta` wide about +z (where the eye looks). */
const eyeCap = (r: number, theta: number) => new THREE.SphereGeometry(r, 20, 5, 0, Math.PI * 2, 0, theta).rotateX(Math.PI / 2)

/** The eye's ball, looking along +z: the gold that glows (`KRAKEN_EYE_MAT`), the weak point. */
export const KRAKEN_EYE_GEO = painted(new THREE.SphereGeometry(EYE_R, 20, 14), '#ffd23a')

/**
 * What makes the ball an eye, in the skin's material so it doesn't glow with the ball (#2123): a dark amber
 * iris round a tall black pupil, a white glint, and heavy lids over its top and bottom.
 */
export const KRAKEN_EYE_FACE_GEO = mergePainted([
  painted(eyeCap(EYE_R * 1.01, 0.45), '#c86a12'),
  painted(eyeCap(EYE_R * 1.02, 0.25).scale(1, 1.7, 1), '#050505'),
  painted(new THREE.SphereGeometry(EYE_R * 0.14, 10, 6), '#ffffff', [EYE_R * 0.3, EYE_R * 0.38, EYE_R * 0.88]),
  painted(new THREE.SphereGeometry(EYE_R * 1.14, 22, 6, 0, Math.PI * 2, 0, Math.PI * 0.28), KRAKEN_SUN, [0, 0, 0], [0.25, 0, 0]),
  painted(new THREE.SphereGeometry(EYE_R * 1.12, 22, 5, 0, Math.PI * 2, Math.PI * 0.78, Math.PI * 0.22), KRAKEN_TEAL, [0, 0, 0], [-0.25, 0, 0]),
])

/** One stroke of the cross over the beaten eye, `turn` radians round from upright. */
const crossStroke = (turn: number) =>
  painted(new THREE.TorusGeometry(EYE_R, EYE_R * 0.15, 6, 10, 1.7).rotateZ(-0.85).rotateY(-Math.PI / 2).rotateZ(turn), '#1a0d10')

/** The beaten Kraken's eye, looking along +z: gone pale and crossed out under a sagging lid, in the skin's material (#3207). */
export const KRAKEN_BEATEN_EYE_GEO = mergePainted([
  painted(new THREE.SphereGeometry(EYE_R, 20, 14), '#ffe9b8'),
  crossStroke(Math.PI / 4),
  crossStroke(-Math.PI / 4),
  painted(new THREE.SphereGeometry(EYE_R * 1.14, 22, 6, 0, Math.PI * 2, 0, Math.PI * 0.2), KRAKEN_SUN, [0, 0, 0], [0.25, 0, 0.3]),
])

export const KRAKEN_EYE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, emissive: '#ffb000', emissiveIntensity: 0.9 }),
  { color: '#fff2b0', intensity: 0.8, power: 2 },
)

/** For ShaderWarmup (`warmable.ts`). */
export const KRAKEN_WARMUP: readonly Warmable[] = [KRAKEN_SKIN_MAT, KRAKEN_PAD_MAT, KRAKEN_EYE_MAT]
