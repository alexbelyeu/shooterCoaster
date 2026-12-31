import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sfx } from '@/audio/sfx'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { eventBus } from '@/core/EventBus'
import { levelTime, useGameStore } from '@/store/useGameStore'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { createRng, hashString } from '@/utils/rng'
import { gradientNoiseGlsl } from '../../shared/noiseGlsl'
import { scaleStreaks } from '../../shared/weatherPulse'
import { FLAME, HALL, PIT, floorAt, toWorld } from './blockout'
import { ALARM_AT, ALARM_LABEL, FIRE_ALARM, FIRE_RAIN, fireAlarm, newAlarmState } from './fireAlarm.hot'
import { ALARM_LIGHT, BEACON_Y, HOUSE_LIGHTS, ROOF_BEAM, SHUTTER } from './grimeShader'
import { GYM_SCALE } from './scale'
import { fogUniforms } from '../../shared/patchShader'
import { worldVertex } from '../../shared/quadVertex'
import { useDispose } from '../../shared/useDispose'

/** The smoke's sheets under the trusses (their bottom chord is at 22.5 m): metres up; the wall ride rolls through them. */
const SMOKE_SHEETS = [19.6, 20.8, 22] as const
/**
 * The smoke thins out round the rider (metres from the camera, #2085): clear within `from`, its full density past `to`. The sheets
 * are flat planes standing in for a layer, so seen from inside it (the wall ride's top, 26–30 s) they stack edge-on into a flat
 * grey wall; thinned near the camera, the rider sees the trusses, lights and walls round them through a haze further off.
 */
const SMOKE_CLEAR = { from: 4, to: 20 } as const
/** The sprinklers: their pipes along the trusses' bottom, raining over the pit and the hall's north half (metres). */
const RAIN = { count: 2400, top: 22.4, minX: 0.5, maxX: 40, speed: 9, length: 1.1, width: 0.05, near: [4, 12] } as const
/** A drop's splash on the floor as it lands (#1881): its ring's widest (metres) and its life (s). */
const SPLASH = { radius: 0.5, life: 0.45 } as const
/** The Flame in world units: the smoke's `at` is world / `GYM_SCALE`, hall-centred, not the blockout's corner frame. */
const FLAME_AT = toWorld({ ...FLAME.centre, y: 0 })
/** Amber beacons high on the long walls, every 16 m as `grimeShader.ts` `alarmFragment` lights the hall from them, and on the Starr's, under the windows (metres). */
const BEACONS: readonly [number, number][] = [
  ...[8, 24, 40, 56, 72].flatMap((x): [number, number][] => [[x, 0.25], [x, HALL.d - 0.25]]),
  [0.25, 6],
  [0.25, HALL.d - 6],
]
const BEACON_COLOUR = new THREE.Color('#ffb347')
/** Green exit signs over the doors: the entrance, the upstairs door and the fire exits either side of the Starr. x, y, z, facing (radians about y). */
const EXITS: readonly [number, number, number, number][] = [
  [76.75, 3.7, HALL.d - 0.1, Math.PI],
  [HALL.w - 0.1, 3.1, 37, -Math.PI / 2],
  [0.1, 3.2, 3, Math.PI / 2],
  [0.1, 3.2, HALL.d - 3, Math.PI / 2],
]
const EXIT_COLOUR = new THREE.Color('#2bd46a')
/** Over 1 at full, so Bloom picks the beacons and signs up. */
const GLOW = { beaconRest: 0.25, beaconPulse: 2.35, sign: 1.8 }

const smokeFragment = /* glsl */ `
  #define FBM_OCTAVES 3
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform float uDensity;
  uniform float uLight;
  varying vec3 vWorld;
  ${gradientNoiseGlsl}
  void main() {
    vec3 at = vWorld / ${GYM_SCALE.toFixed(1)};
    // Each sheet rolls its own way along the hall, thickest over the Flame it comes off
    float layer = at.y * 3.7;
    vec2 p = at.xz * 0.07 + vec2(uTime * 0.03 + layer, layer * 0.6);
    float n = fbm(p + fbm(p * 1.7 - uTime * 0.02) * 0.6);
    vec2 off = (at.xz - vec2(${(FLAME_AT.x / GYM_SCALE).toFixed(1)}, ${(FLAME_AT.z / GYM_SCALE).toFixed(1)})) / vec2(26.0, 14.0);
    float over = exp(-dot(off, off));
    float density = smoothstep(-0.25, 0.45, n + uDensity - 1.0 + over * 0.5) * (0.5 + 0.3 * over) * uDensity;
    density *= smoothstep(${SMOKE_CLEAR.from.toFixed(1)}, ${SMOKE_CLEAR.to.toFixed(1)}, distance(vWorld, cameraPosition) / ${GYM_SCALE.toFixed(1)});
    #ifdef USE_FOG
      density *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor = vec4(vec3(0.52, 0.5, 0.47) * uLight * density, density);
  }
`

/** How far a drop has fallen (world units): to the floor under it, then again from the top. */
const dropFall = /* glsl */ `
  float dropFall() {
    float range = ${(RAIN.top * GYM_SCALE).toFixed(1)} - aDrop.z;
    return mod(uTime * ${(RAIN.speed * GYM_SCALE).toFixed(1)} + aDrop.w * range, range);
  }
`

const rainVertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aDrop; // x, z, the floor under it (world units), and its phase
  uniform float uTime;
  uniform float uRain;
  varying float vAlong;
  varying float vNear;
  ${dropFall}
  void main() {
    float fallen = dropFall();
    vec3 head = vec3(aDrop.x, ${(RAIN.top * GYM_SCALE).toFixed(1)} - fallen, aDrop.y);
    // Upright, turned to face the camera round y; a drop whose share of the rain isn't on yet has no width
    vec3 toCam = cameraPosition - head;
    vec3 across = normalize(vec3(toCam.z, 0.0, -toCam.x) + 1e-4);
    float on = step(fract(aDrop.w * 7.31), uRain);
    vec3 pos = head + across * position.x * ${(RAIN.width * GYM_SCALE).toFixed(2)} * on
      + vec3(0.0, position.y * min(${(RAIN.length * GYM_SCALE).toFixed(1)}, fallen), 0.0);
    vAlong = position.y;
    vec4 mvPosition = viewMatrix * vec4(pos, 1.0);
    // A drop passing the lens would fill a patch of the screen for one frame: fade the near ones out (RIDE-KIT rule 8)
    vNear = smoothstep(${(RAIN.near[0] * GYM_SCALE).toFixed(1)}, ${(RAIN.near[1] * GYM_SCALE).toFixed(1)}, -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const rainFragment = /* glsl */ `
  #include <fog_pars_fragment>
  varying float vAlong;
  varying float vNear;
  void main() {
    // Bright at the head, trailing off up the streak; blue, so it reads as water, not chalk (#1751)
    float a = (1.0 - vAlong) * 0.44 * vNear;
    #ifdef USE_FOG
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor = vec4(vec3(0.38, 0.6, 0.92) * a, a);
  }
`

/** The rain's own drops again, each a ring flat on the floor where it just landed (#1881). */
const splashVertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aDrop;
  uniform float uTime;
  uniform float uRain;
  varying vec2 vUv;
  varying float vAge;
  ${dropFall}
  void main() {
    float fallen = dropFall();
    vAge = fallen / ${(RAIN.speed * GYM_SCALE * SPLASH.life).toFixed(1)};
    float on = step(fract(aDrop.w * 7.31), uRain) * step(vAge, 1.0);
    vUv = vec2(position.x, position.y * 2.0 - 1.0);
    float r = ${(SPLASH.radius * GYM_SCALE).toFixed(1)} * sqrt(vAge) * on;
    // A few cm off the floor, so it never z-fights
    vec4 mvPosition = viewMatrix * vec4(aDrop.x + vUv.x * r, aDrop.z + 3.0, aDrop.y + vUv.y * r, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const splashFragment = /* glsl */ `
  #include <fog_pars_fragment>
  varying vec2 vUv;
  varying float vAge;
  void main() {
    float d = length(vUv);
    float a = smoothstep(0.5, 0.85, d) * smoothstep(1.0, 0.85, d) * (1.0 - vAge);
    #ifdef USE_FOG
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor = vec4(vec3(0.5, 0.7, 0.95) * a, a);
  }
`

/** The smoke's sheets, one geometry: the hall's whole plan at each height. */
function smokeGeometry(): THREE.BufferGeometry {
  const centre = toWorld({ x: HALL.w / 2, y: 0, z: HALL.d / 2 })
  return mergeGeometries(
    SMOKE_SHEETS.map((y) =>
      new THREE.PlaneGeometry((HALL.w - 1) * GYM_SCALE, (HALL.d - 1) * GYM_SCALE).rotateX(-Math.PI / 2).translate(centre.x, y * GYM_SCALE, centre.z),
    ),
  )
}

/** Every drop's streak as one instance of a unit quad (x across -1..1, y up 0..1), spread over the rain's plan from a seeded rng, built for the
 * most any device draws (`FireAlarm` sets how many it draws). */
function rainGeometry(): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const drops = new Float32Array(RAIN.count * 4)
  const rng = createRng(hashString('gym:sprinklers'))
  for (let i = 0; i < RAIN.count; i++) {
    const x = rng.range(RAIN.minX, RAIN.maxX)
    const z = rng.range(0.5, HALL.d - 0.5)
    const floor = floorAt(x, z) + (floorAt(x, z) < 0 ? PIT.mats : 0)
    const world = toWorld({ x, y: floor, z })
    drops.set([world.x, world.z, world.y, rng()], i * 4)
  }
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 4))
  // The drops move in the vertex shader: bound the whole rain so it is never culled
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), HALL.w * GYM_SCALE)
  return geometry
}

/** Small boxes on the walls, each turned by `facing` about y, merged into one geometry. */
function wallBoxes(spots: readonly [number, number, number, number][], size: [number, number, number]): THREE.BufferGeometry {
  return mergeGeometries(
    spots.map(([x, y, z, facing]) => {
      const at = toWorld({ x, y, z })
      return new THREE.BoxGeometry(size[0] * GYM_SCALE, size[1] * GYM_SCALE, size[2] * GYM_SCALE).rotateY(facing).translate(at.x, at.y, at.z)
    }),
  )
}

/** The smoke, the rain and its splashes: see-through, fading into the fog, seen from both sides. */
const veil = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.MaterialParameters) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { ...fogUniforms(), uTime: { value: 0 }, ...uniforms },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    ...blending,
  })
const RAINING = { uRain: FIRE_RAIN }
const ADDED: THREE.MaterialParameters = { blending: THREE.AdditiveBlending }

interface FireAlarmProps {
  /** The strip lights' level before the alarm (lower after hours) and the light fittings' material and its level. */
  houseLights: number
  fittings: THREE.MeshBasicMaterial
  fittingsLevel: number
  /** After hours: the hall's night light is on, and the later fire engines' headlights come in the Medusa's fight. */
  night: boolean
}

/**
 * Level 6's fire alarm (#1392, timeline in pure `fireAlarm.hot.ts`): the Flame's smoke in sheets under the trusses from
 * the start, then at the auto-belay drop the house lights down, amber beacons pulsing, the exit signs lit and the
 * sprinklers' rain over the pit and the north hall, splashing where it lands, in five draw calls; the banner as it
 * sounds. It owns the strip lights' level (`HOUSE_LIGHTS`) and the fittings' glow while mounted.
 */
export default function FireAlarm({ houseLights, fittings, fittingsLevel, night }: FireAlarmProps) {
  const smoke = useMemo(smokeGeometry, [])
  const rain = useMemo(rainGeometry, [])
  const drops = scaleStreaks(RAIN.count, useQualityProfile().particleScale, isCoarsePointer)
  // As many drops as the shared weather would draw on this device; at least one, so its program is always warmed
  useEffect(() => {
    rain.instanceCount = Math.max(1, drops)
  }, [rain, drops])
  const beacons = useMemo(() => wallBoxes(BEACONS.map(([x, z]) => [x, BEACON_Y, z, 0]), [0.4, 0.4, 0.4]), [])
  const signs = useMemo(() => wallBoxes(EXITS, [1.1, 0.4, 0.08]), [])
  const materials = useMemo(
    () => ({
      smoke: veil(worldVertex, smokeFragment, { uDensity: { value: 0 }, uLight: { value: 1 } }, {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
      rain: veil(rainVertex, rainFragment, RAINING, ADDED),
      splash: veil(splashVertex, splashFragment, RAINING, ADDED),
      beacon: new THREE.MeshBasicMaterial({ color: BEACON_COLOUR.clone(), toneMapped: false }),
      sign: new THREE.MeshBasicMaterial({ color: EXIT_COLOUR.clone(), toneMapped: false }),
    }),
    [],
  )
  useEffect(() => {
    FIRE_ALARM.at = ALARM_AT
    return () => {
      FIRE_ALARM.at = Number.POSITIVE_INFINITY
      FIRE_RAIN.value = SHUTTER.value = ROOF_BEAM.value = 0
      sfx().rain(0)
    }
  }, [])
  useDispose(smoke, rain, beacons, signs, materials)

  const state = useRef(newAlarmState()).current
  /** The level second last frame, to announce the alarm once as play crosses it (not at a Boss Rush stage's start). */
  const lastT = useRef(Number.POSITIVE_INFINITY)

  useFrame(() => {
    const { phase } = useGameStore.getState()
    const t = levelTime()
    const playing = phase === 'playing'
    if (playing && lastT.current < ALARM_AT && t >= ALARM_AT) {
      eventBus.emit('wave:announce', ALARM_LABEL)
      sfx().fireBell()
    }
    lastT.current = t
    const s = fireAlarm(t, state)
    sfx().rain(playing ? s.rain : 0)
    // The strip lights' pools all but go: in a long chain they are a deep blue that drowned the hall (#2853)
    HOUSE_LIGHTS.value = houseLights * (1 - 0.85 * s.emergency)
    fittings.color.setScalar(fittingsLevel * s.lights)
    // Reduced motion holds the beacons at their middle
    const beacon = prefersReducedMotion() ? 0.5 * s.alarm : s.beacon
    // The alarm's lamps come up as the house lights go down; after hours they burn lower, so the Night Ride stays the darker one
    ALARM_LIGHT.value.set((s.emergency * (1 + houseLights)) / 2, beacon, Number(night))
    const u = materials.smoke.uniforms
    u.uTime.value = t
    u.uDensity.value = s.smoke
    u.uLight.value = houseLights * s.lights
    materials.rain.uniforms.uTime.value = t
    materials.splash.uniforms.uTime.value = t
    FIRE_RAIN.value = s.rain
    ROOF_BEAM.value = night ? s.roofBeam : 0
    SHUTTER.value = s.shutters + ROOF_BEAM.value
    materials.beacon.color.copy(BEACON_COLOUR).multiplyScalar(GLOW.beaconRest + GLOW.beaconPulse * beacon)
    materials.sign.color.copy(EXIT_COLOUR).multiplyScalar(GLOW.sign * s.signs)
  })

  return (
    <>
      <mesh geometry={smoke} material={materials.smoke} />
      {/* Drawn from the start, its drops without width until they fall, so its program is warmed with the rest */}
      <mesh geometry={rain} material={materials.rain} frustumCulled={false} />
      <mesh geometry={rain} material={materials.splash} frustumCulled={false} />
      <mesh geometry={beacons} material={materials.beacon} />
      <mesh geometry={signs} material={materials.sign} />
    </>
  )
}
