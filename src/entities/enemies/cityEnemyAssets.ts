import { ADDITIVE } from '@/levels/environments/shared/lampGlow'
import * as THREE from 'three'
import { mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import { patchShader } from '@/levels/environments/shared/patchShader'
import { EnemyFleet } from './enemyFleet'
import { withEmissivePatch, withRim } from './enemyRim'
import { BEAM } from '@/entities/spawning/surveillance.hot'
import {
  BOT_FACE, BOT_GLYPH, DRONE_BLIND_RIM, DRONE_BODY, DRONE_DOME, DRONE_GLOW, DRONE_TAIL, REPAIR_BODY, REPAIR_GLOW, REPAIR_TIP, SPOTTER_LAMP,
} from './enemyPalette'
import type { Warmable } from './warmable'

// Neon Metropolis's enemies (briefs in docs/art/ENEMIES.md): the hover drone (#323), the billboard bot (#963) and the repair drone (#1613). +z faces the rider, +y is up.
// Only the city world imports it (its `CITY_ENEMY_WARMUP` in `World.warmup`), so ShaderWarmup compiles every material here.

/** Live enemies of one kind a fleet draws at once; any past it draw themselves. */
const FLEET_SIZE = 128

/** Where the four rotors sit: the ends of the X of arms, in the model's units. */
const ROTOR_REACH = 3.2
const ROTORS = [45, 135, 225, 315].map((deg) => {
  const a = (deg * Math.PI) / 180
  return [Math.sin(a) * ROTOR_REACH, 0.15, Math.cos(a) * ROTOR_REACH] as [number, number, number]
})

// One geometry and one material, so every drone on screen is one instance of `DRONE_FLEET` (#881, #1108): the dark frame is
// lit, the glowing parts are painted bright and the material lights them itself (`DRONE_GLOW_APPLY`).

/** The drone's dark frame: puck, dome, the X of arms, the rotor hubs and the eye's housing. */
const DRONE_FRAME = [
  painted(new THREE.CylinderGeometry(2.0, 2.3, 1.1, 8), DRONE_BODY),
  painted(new THREE.SphereGeometry(1.4, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), DRONE_DOME, [0, 0.5, 0]),
  ...[1, -1].map((s) => painted(new THREE.BoxGeometry(0.5, 0.35, ROTOR_REACH * 2), DRONE_BODY, [0, 0.1, 0], [0, (s * Math.PI) / 4, 0])),
  ...ROTORS.map((p) => painted(new THREE.CylinderGeometry(0.35, 0.4, 0.6, 6), DRONE_DOME, p)),
  painted(new THREE.SphereGeometry(0.8, 8, 5), DRONE_BODY, [0, -0.2, 1.9]),
]

/** What burns on the drone: the rotor rings (eight-sided like the puck, #2104: half its triangles were the rings) and the eye in cyan, a magenta tail light. */
const DRONE_LIGHTS = [
  ...ROTORS.map((p) => painted(new THREE.TorusGeometry(1.15, 0.16, 3, 8), DRONE_GLOW, [p[0], p[1] + 0.25, p[2]], [Math.PI / 2, 0, 0])),
  painted(new THREE.SphereGeometry(0.5, 8, 5), DRONE_GLOW, [0, -0.2, 2.45]),
  painted(new THREE.BoxGeometry(0.9, 0.3, 0.3), DRONE_TAIL, [0, 0.1, -2.35]),
]

export const DRONE_GEO = mergePainted([...DRONE_FRAME, ...DRONE_LIGHTS])

// The frame's paint is dark (no channel above ~0.1 linear) and the lights' bright (one channel at 1): a bright vertex
// colour drops its lit diffuse and burns at 1.8x, unlit as a basic material would draw it, for the bloom to take.
// `droneGlow` is how bright: 1.8, or a blind drone's dimmed eye and rings (#1404).
const DRONE_GLOW_APPLY = /* glsl */ `{
  float glow = smoothstep(0.4, 0.7, max(vColor.r, max(vColor.g, vColor.b)));
  diffuseColor.rgb *= 1.0 - glow;
  totalEmissiveRadiance += vColor.rgb * glow * droneGlow;
}`

/**
 * Gunmetal that catches the sky's haze, under a rim: a dark machine reads by its edges at night (the dark rule), its
 * bright paint burning. One program for every city machine (the drone, the Helicopter's parts): only uniforms differ.
 */
export function cityMachineMaterial(rim: THREE.ColorRepresentation, glow = 1.8, rimIntensity = 0.9): THREE.MeshStandardMaterial {
  return withEmissivePatch(withRim(new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.55,
    roughness: 0.35,
    flatShading: true,
  }), { color: rim, intensity: rimIntensity, power: 2.0 }), 'drone-glow', { droneGlow: { value: glow } }, 'uniform float droneGlow;', DRONE_GLOW_APPLY)
}

export const DRONE_MAT = cityMachineMaterial(DRONE_GLOW)
/** Every live drone in one draw call: a level 7 wave puts 30 on screen. */
export const DRONE_FLEET = new EnemyFleet(DRONE_GEO, DRONE_MAT, FLEET_SIZE)

/** A blind drone (#1404, its spotter shot): the same drone, its eye and rotor rings dimmed, its rim grey; a fleet of its own. */
export const DRONE_BLIND_MAT = cityMachineMaterial(DRONE_BLIND_RIM, 0.25, 0.5)
export const DRONE_BLIND_FLEET = new EnemyFleet(DRONE_GEO, DRONE_BLIND_MAT, FLEET_SIZE)

/** Multiplies painted `g`'s colours by `k(x, z)` at each vertex; returns it. */
export function shadedBy(g: THREE.BufferGeometry, k: (x: number, z: number) => number): THREE.BufferGeometry {
  const { position, color } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const a = k(position.getX(i), position.getZ(i))
    color.setXYZ(i, color.getX(i) * a, color.getY(i) * a, color.getZ(i) * a)
  }
  return g
}

/** An open cone of light, its apex at the origin, along +z. Its look is `beamMaterial`'s. */
export const beamCone = (length: number, spread: number, color: string): THREE.BufferGeometry =>
  painted(new THREE.ConeGeometry(length * spread, length, 24, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2), color)

const SPOTTER_SPREAD = Math.tan(BEAM.drawHalfAngle)
/**
 * A spotter's searchlight (#1404): the lamp's warm face and, from it along +z, the beam's open cone, `BEAM.length` long
 * and `BEAM.drawHalfAngle` wide. Never scaled: the lamp stays the drone's size.
 */
export const SPOTTER_BEAM_GEO = mergePainted([
  beamCone(BEAM.length, SPOTTER_SPREAD, SPOTTER_LAMP),
  ...[0, Math.PI].map((yaw) => painted(new THREE.CircleGeometry(9, 14), SPOTTER_LAMP, [0, 0, 1], [0, yaw, 0])),
])

/** Vertex-coloured light added to what is behind it, clear of the fog. */
export const lightMaterial = (options: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ vertexColors: true, ...ADDITIVE, fog: false, ...options })

/** The light a beam adds at the lamp, of its own colour: across its width, and more along its middle. Well under white, so what stands behind shows through. */
const BEAM_HAZE = 0.2
const BEAM_CORE = 0.5

const beamVaryings = /* glsl */ `
varying vec3 vBeamView;
varying vec3 vBeamOut;
varying vec3 vBeamAxis;
varying float vBeamZ;
varying float vBeamSeen;
`
/**
 * Light in haze (#3172), for a `beamCone` of the same `length` and `spread`: bright along its middle, nothing at its
 * outline, dying away along its length. One wall of the cone is shaded for the whole beam: the far one (`BackSide`) also
 * works for a rider inside it, the near one (`FrontSide`) for a beam the ground cuts off.
 * It fades in over view depths of 10 to 70 (#2200): a sweep that passes the lens fills half the frame for one step and
 * is gone the next, the flicker RIDE-KIT rule 8 counts. The lamp's face, at the cone's very tip, keeps its glow.
 */
export function beamMaterial(length: number, spread: number, options: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
  return patchShader(lightMaterial(options), 'searchlight', { beamLength: { value: length }, beamSpread: { value: spread } }, {
    common: `uniform float beamLength;
uniform float beamSpread;${beamVaryings}`,
    project_vertex: /* glsl */ `
mat4 beamToView = modelViewMatrix;
#ifdef USE_INSTANCING
  beamToView = modelViewMatrix * instanceMatrix;
#endif
vBeamView = -mvPosition.xyz;
vBeamOut = mat3(beamToView) * vec3(position.xy, 0.0);
vBeamAxis = mat3(beamToView) * vec3(0.0, 0.0, 1.0);
vBeamZ = position.z / beamLength;
// Half of it for an eye inside the beam, none once the lamp is behind that eye: a wash over the frame, not a beam.
vec3 beamLamp = beamToView[3].xyz;
vec3 beamDir = normalize(vBeamAxis);
float eyeAlong = dot(-beamLamp, beamDir);
float eyeOut = length(beamLamp + beamDir * eyeAlong);
float outside = eyeAlong > 0.0 ? smoothstep(1.0, 1.6, eyeOut / (beamSpread * eyeAlong)) : 1.0;
vBeamSeen = max(outside, 0.5 * smoothstep(0.0, 60.0, -beamLamp.z));
`,
  }, {
    common: `uniform float beamLength;
uniform float beamSpread;${beamVaryings}`,
    opaque_fragment: /* glsl */ `
if (vBeamZ > 0.002) {
  vec3 eye = normalize(vBeamView);
  vec3 axis = normalize(vBeamAxis);
  float along = dot(eye, axis);
  float across = sqrt(max(1.0 - along * along, 1e-4));
  // How squarely the wall faces the eye, over the most any part of it does: 1 along the middle, 0 at the outline.
  // rim: the share of the wall's length over which it fades to its open end, long on the far one, seen end on.
  #ifdef FLIP_SIDED
    float wall = -1.0;
    float rim = 0.8;
  #else
    float wall = 1.0;
    float rim = 0.25;
  #endif
  float lean = beamSpread * along;
  float middle = clamp(wall * (dot(eye, normalize(vBeamOut)) - lean) / max(across - wall * lean, 1e-3), 0.0, 1.0);
  // From this wall to where the sight line passes the axis: a beam turned on the rider is lit at its lamp, not at its spent end.
  // Never past the wall: a line that leaves the beam before it nears the axis stops there.
  float inward = wall * max(wall * dot(eye, vBeamOut), 0.0) / (across * across);
  float left = 1.0 - clamp(vBeamZ - along * inward / (length(vBeamAxis) * beamLength), 0.0, 1.0);
  // Along the axis itself that nearest point flips from far ahead to behind the eye, so the light is gone by then.
  float haze = middle * middle * smoothstep(0.0, 0.1, across);
  gl_FragColor.rgb *= (${BEAM_HAZE.toFixed(2)} * haze + ${BEAM_CORE.toFixed(2)} * pow(haze, 8.0) * left) * left * vBeamSeen
    * smoothstep(0.0, rim, 1.0 - vBeamZ) * smoothstep(10.0, 70.0, vBeamView.z + inward * eye.z);
}
`,
  })
}

// Drawn over the towers, so a squad behind them still shows its beam (#1404).
export const SPOTTER_BEAM_MAT = beamMaterial(BEAM.length, SPOTTER_SPREAD, { depthTest: false, side: THREE.BackSide })
/** Every spotter's searchlight in one draw call. */
export const SPOTTER_BEAM_FLEET = new EnemyFleet(SPOTTER_BEAM_GEO, SPOTTER_BEAM_MAT, 16)
SPOTTER_BEAM_FLEET.renderOrder = 2

// The billboard bot (#963): a lit sign on two legs, feet at y = 0, painted by the drone's rule (dark lit, bright burns).

const SIGN = { w: 6, h: 4.2, y: 3.6 }
const FRAME_TOP = SIGN.y + (SIGN.h + 0.5) / 2
const BULB_Y = FRAME_TOP + 0.8
export const BOT_HEIGHT = BULB_Y + 0.35

const BOT_FRAME = [
  painted(new THREE.BoxGeometry(SIGN.w + 0.5, SIGN.h + 0.5, 0.5), DRONE_BODY, [0, SIGN.y, 0]),
  ...[-1, 1].flatMap((s) => [
    painted(new THREE.BoxGeometry(0.4, 1.4, 0.4), DRONE_BODY, [s * 1.4, 0.75, 0]),
    painted(new THREE.BoxGeometry(0.9, 0.3, 1.2), DRONE_DOME, [s * 1.4, 0.15, 0.2]),
    painted(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 4), DRONE_BODY, [s * (SIGN.w / 2 - 0.2), FRAME_TOP + 0.25, 0]),
  ]),
]

/** Two slanted eyes and a zigzag mouth, raised off the face so they never z-fight with it. */
const BOT_GLYPHS = [
  ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(1.4, 0.55, 0.2), BOT_GLYPH, [s * 1.2, SIGN.y + 0.7, 0.45], [0, 0, s * 0.3])),
  ...[-1.5, -0.5, 0.5, 1.5].map((x, i) => painted(new THREE.BoxGeometry(1.15, 0.35, 0.2), BOT_GLYPH, [x, SIGN.y - 0.9, 0.45], [0, 0, i % 2 ? -0.45 : 0.45])),
]

const BOT_LIGHTS = [
  painted(new THREE.BoxGeometry(SIGN.w - 0.4, SIGN.h - 0.4, 0.3), BOT_FACE, [0, SIGN.y, 0.2]),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.35, 6, 4), DRONE_GLOW, [s * (SIGN.w / 2 - 0.2), BULB_Y, 0])),
]

export const BOT_GEO = mergePainted([...BOT_FRAME, ...BOT_GLYPHS, ...BOT_LIGHTS])

export const BOT_MAT = cityMachineMaterial(BOT_FACE)
export const BOT_FLEET = new EnemyFleet(BOT_GEO, BOT_MAT, FLEET_SIZE)

// The repair drone (#1613): smaller than the hover drone, orange, two rotors side by side instead of four, and a jointed
// tool arm reaching down and forward to a white-hot welder tip. Painted by the drone's rule.

const REPAIR_ROTOR_X = 2.8
/** Where the welder tip burns, in the model's units: under and ahead of the body, where a wreck is mended. */
export const REPAIR_TIP_AT: [number, number, number] = [0, -3.6, 2.4]

const REPAIR_FRAME = [
  painted(new THREE.CylinderGeometry(1.5, 1.8, 1.3, 8), REPAIR_BODY),
  painted(new THREE.SphereGeometry(1.0, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), DRONE_DOME, [0, 0.6, 0]),
  painted(new THREE.BoxGeometry(REPAIR_ROTOR_X * 2, 0.35, 0.5), DRONE_BODY, [0, 0.15, 0]),
  ...[-1, 1].map((s) => painted(new THREE.CylinderGeometry(0.35, 0.4, 0.6, 6), REPAIR_BODY, [s * REPAIR_ROTOR_X, 0.2, 0])),
  // The arm: shoulder at the body's front underside, elbow forward, forearm down to the tip, two claw fingers round it.
  painted(new THREE.BoxGeometry(0.4, 2.2, 0.4), DRONE_DOME, [0, -1.2, 1.2], [-0.75, 0, 0]),
  painted(new THREE.BoxGeometry(0.35, 1.9, 0.35), DRONE_DOME, [0, -2.6, 2.2], [-0.15, 0, 0]),
  ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(0.2, 0.8, 0.2), REPAIR_BODY, [s * 0.35, REPAIR_TIP_AT[1] + 0.1, REPAIR_TIP_AT[2]], [0, 0, s * 0.4])),
]

const REPAIR_LIGHTS = [
  ...[-1, 1].map((s) => painted(new THREE.TorusGeometry(1.25, 0.17, 3, 14), REPAIR_GLOW, [s * REPAIR_ROTOR_X, 0.45, 0], [Math.PI / 2, 0, 0])),
  painted(new THREE.SphereGeometry(0.35, 6, 4), REPAIR_TIP, REPAIR_TIP_AT),
  painted(new THREE.SphereGeometry(0.4, 6, 4), REPAIR_GLOW, [0, 0, 1.75]),
]

export const REPAIR_GEO = mergePainted([...REPAIR_FRAME, ...REPAIR_LIGHTS])
export const REPAIR_MAT = cityMachineMaterial(REPAIR_GLOW)
/** Every live repair drone in one draw call. */
export const REPAIR_FLEET = new EnemyFleet(REPAIR_GEO, REPAIR_MAT, 16)

/** For ShaderWarmup (`warmable.ts`). */
export const CITY_ENEMY_WARMUP: readonly Warmable[] = [
  DRONE_MAT, DRONE_FLEET, DRONE_BLIND_MAT, DRONE_BLIND_FLEET, SPOTTER_BEAM_MAT, SPOTTER_BEAM_FLEET, BOT_MAT, BOT_FLEET, REPAIR_MAT, REPAIR_FLEET,
]
