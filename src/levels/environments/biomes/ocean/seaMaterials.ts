import * as THREE from 'three'
import { WATER_WAVE_GLSL } from '../../shared/waterWaves'
import { KELP_HEIGHT } from './seaDimensions'
import { patchShader } from '../../shared/patchShader'
import { createWhaleGeometry } from './seaProps'

/** `uTime` must be advanced with `sceneSeconds(clock.elapsedTime)`, the water's clock, so foam stays on the waves. */
export interface AnimatedMaterial<T extends THREE.Material> {
  material: T
  uTime: { value: number }
}

/** Inner radius 1, so the instance scale is the inner radius in world units. */
export const FOAM_OUTER = 1.8

export function createFoamRingGeometry(): THREE.BufferGeometry {
  return new THREE.RingGeometry(1, FOAM_OUTER, 32, 1).rotateX(-Math.PI / 2)
}

const foamVertex = /* glsl */ `
  uniform float uTime;
  uniform float uFadeNear;
  uniform float uFadeFar;
  varying float vRing;
  varying float vAngle;
  varying float vSeed;
  varying float vFade;
  ${WATER_WAVE_GLSL}

  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    world.y = waterWave(world.xz, uTime) + 0.8;
    vRing = (length(position.xz) - 1.0) / ${FOAM_OUTER - 1};
    vAngle = atan(position.z, position.x);
    vSeed = fract(instanceMatrix[3].x * 0.0137 + instanceMatrix[3].z * 0.0071);
    vec4 mv = viewMatrix * world;
    vFade = 1.0 - smoothstep(uFadeNear, uFadeFar, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`

const foamFragment = /* glsl */ `
  uniform float uTime;
  varying float vRing;
  varying float vAngle;
  varying float vSeed;
  varying float vFade;

  void main() {
    float seed = vSeed * 6.2832;
    float body = pow(1.0 - vRing, 1.8);
    float lace = 0.6 + 0.4 * sin(vAngle * 9.0 + uTime * 0.7 + seed) *
                             sin(vAngle * 5.0 - uTime * 0.45 + seed * 2.0 + vRing * 6.0);
    float wave = fract(uTime * 0.22 + vSeed);
    float wash = (1.0 - smoothstep(0.0, 0.1, abs(vRing - wave))) * (1.0 - wave) * 0.7;
    float a = clamp(body * lace + wash, 0.0, 1.0) * vFade;
    gl_FragColor = vec4(0.823, 0.973, 1.0, a); // #eafcff, linear
  }
`

export function createFoamMaterial(fadeNear: number, fadeFar: number): AnimatedMaterial<THREE.ShaderMaterial> {
  const uTime = { value: 0 }
  const material = new THREE.ShaderMaterial({
    vertexShader: foamVertex,
    fragmentShader: foamFragment,
    uniforms: {
      uTime,
      uFadeNear: { value: fadeNear },
      uFadeFar: { value: fadeFar },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  return { material, uTime }
}

/** The sea stacks', rocks' and arch's stone. */
export function createRockMaterial(): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x333333, shininess: 18 })
}

/** Glows in its own vertex × instance colour so it stays saturated under the teal water. */
export function createCoralMaterial(glow: number): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true,
    flatShading: true,
    specular: 0x444444,
    shininess: 30,
  })
  patchShader(material, `sc-coral-glow-${glow}`, {}, {}, {
    emissivemap_fragment: /* glsl */ `  totalEmissiveRadiance += vColor.rgb * ${glow.toFixed(2)};`,
  })
  return material
}

/** `material`, its vertices moved by `move` (GLSL), which reads `uTime`. */
function swaying<T extends THREE.Material>(material: T, key: string, move: string): AnimatedMaterial<T> {
  const uTime = { value: 0 }
  patchShader(material, key, { uTime }, { common: 'uniform float uTime;', begin_vertex: move })
  return { material, uTime }
}

export const createKelpMaterial = () =>
  swaying(
    new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2c3f0c, specular: 0x223311, shininess: 20 }),
    'sc-kelp-sway',
    /* glsl */ `  {
    float ph = instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.03;
    float bend = 4.0 * pow(position.y / ${KELP_HEIGHT}., 2.0);
    transformed.x += sin(uTime * 1.1 + ph) * bend;
    transformed.z += cos(uTime * 0.8 + ph * 1.3) * bend * 0.6;
  }`,
  )

export const createGullMaterial = () =>
  swaying(
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    'sc-gull-flap',
    /* glsl */ `  {
    float id = float(gl_InstanceID);
    float burst = 0.35 + 0.65 * smoothstep(-0.2, 0.6, sin(uTime * 0.6 + id * 2.3));
    transformed.y += sin(uTime * 7.0 + id * 1.7) * max(0.0, abs(position.x) - 1.0) * 0.41 * burst;
  }`,
  )

export const createWhale = (length: number, emissive = 0) => ({
  geometry: createWhaleGeometry(length),
  material: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive }),
})
