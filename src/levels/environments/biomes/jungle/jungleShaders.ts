import * as THREE from 'three'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'

// Jungle Ruins' mist banks lying in the valleys (#870); the waterfall's sheet is `shared/waterfall.ts`.

const mistVertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec2 aCorner;
  attribute vec2 aHalfSize;
  attribute float aSeed;
  varying vec2 vCorner;
  varying float vSeed;
  varying float vNear;
  void main() {
    // Turned to the camera about y only, so a bank lies level along its valley
    vec3 center = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 toCam = cameraPosition - center;
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
    vec3 world = center + right * aCorner.x * aHalfSize.x + vec3(0.0, aCorner.y * aHalfSize.y, 0.0);
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vCorner = aCorner;
    vSeed = aSeed;
    // A bank the rider rides into thins out instead of filling the screen
    vNear = smoothstep(90.0, 360.0, length(toCam));
    #include <fog_vertex>
  }
`

const mistFragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vCorner;
  varying float vSeed;
  varying float vNear;
  ${valueNoiseGlsl}
  void main() {
    vec2 q = vCorner * vec2(3.0, 1.2) + vec2(vSeed * 31.0 + uTime * 0.04, vSeed * 7.0);
    float n = 0.65 * vnoise(q) + 0.35 * vnoise(q * 2.3 + vec2(-uTime * 0.06, 3.1));
    // Flat-bottomed: dense low, wisping out at the top and the ends
    float body = (1.0 - smoothstep(0.3, 1.0, abs(vCorner.x) + n * 0.25)) * (1.0 - smoothstep(-0.2, 1.0, vCorner.y + n * 0.5));
    body *= smoothstep(-1.0, -0.6, vCorner.y);
    gl_FragColor = vec4(uColor, body * (0.55 + 0.45 * n) * uOpacity * vNear);
    #include <fog_fragment>
  }
`

/** Soft mist banks (merged billboards from `mistGeometry`). Drive `uTime`. */
export function createMistMaterial(color: THREE.ColorRepresentation, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }]),
    transparent: true,
    depthWrite: false,
    fog: true,
  })
}

export interface MistBank {
  x: number
  y: number
  z: number
  halfWidth: number
  halfHeight: number
}

/** One quad per bank, every corner at its bank's centre: the vertex shader spreads them to face the camera. */
export function mistGeometry(banks: readonly MistBank[]): THREE.BufferGeometry {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
  const position = new Float32Array(banks.length * 18)
  const corner = new Float32Array(banks.length * 12)
  const half = new Float32Array(banks.length * 12)
  const seed = new Float32Array(banks.length * 6)
  banks.forEach((b, i) => {
    corners.forEach(([cx, cy], k) => {
      const v = i * 6 + k
      position.set([b.x, b.y, b.z], v * 3)
      corner.set([cx, cy], v * 2)
      half.set([b.halfWidth, b.halfHeight], v * 2)
      seed[v] = (i * 0.618) % 1
    })
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
  geo.setAttribute('aHalfSize', new THREE.BufferAttribute(half, 2))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  // The quads spread far past their centres: bound them generously so they are never culled while in view
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  return geo
}

// The Night Ride's fireflies (#1296): points drifting on slow loops round where they were placed and blinking on and off,
// all in the vertex shader from `uTime` (a game clock), so a frame writes one uniform.

const fireflyVertex = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uSize;
  uniform float uScale;
  uniform float uOn;
  varying float vGlow;
  void main() {
    float t = uTime + aPhase * 40.0;
    vec3 p = position + vec3(sin(t * 0.43), 0.5 * sin(t * 0.71 + 1.3), cos(t * 0.37)) * 7.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // On for about half of each blink, each fly at its own rate; fading out with distance rather than into the fog
    vGlow = uOn * smoothstep(0.1, 0.8, sin(t * (0.9 + 0.8 * aPhase))) * (1.0 - smoothstep(500.0, 1100.0, -mv.z));
    gl_PointSize = clamp(uSize * uScale / -mv.z, 2.0, 28.0);
    gl_Position = projectionMatrix * mv;
  }
`

const fireflyFragment = /* glsl */ `
  uniform sampler2D uDot;
  uniform vec3 uColor;
  varying float vGlow;
  void main() {
    float a = texture2D(uDot, gl_PointCoord).a * vGlow;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`

/**
 * Fireflies over `fireflyGeometry`: drive `uTime`, and `uScale` (half the drawing buffer's height, as three's own points take
 * it); `uOn` fades them all (the Bloom's nave flies come in with its growth).
 */
export function createFireflyMaterial(dot: THREE.Texture, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: fireflyVertex,
    fragmentShader: fireflyFragment,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size },
      uScale: { value: 1 },
      uOn: { value: 1 },
      uDot: { value: dot },
      // Over 1 so the bloom takes them
      uColor: { value: new THREE.Color(1.5, 1.9, 0.6) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

/** One point per fly, its `aPhase` the fly's own. */
export function fireflyGeometry(flies: readonly { x: number; y: number; z: number; phase: number }[]): THREE.BufferGeometry {
  const position = new Float32Array(flies.length * 3)
  const phase = new Float32Array(flies.length)
  flies.forEach((f, i) => {
    position.set([f.x, f.y, f.z], i * 3)
    phase[i] = f.phase
  })
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(position, 3))
    .setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
}

// The Bloom (#1418): its creepers, leaves and flowers in one mesh grown in the vertex shader. Each piece scales up from its
// `aPivot` (a rib segment's foot-ward end, a leaf's stem, a flower's base) as `uGrowth` passes its `aGrow`, so a creeper
// climbs from its feet to its crown along its own line, and a frame writes one uniform.

/** The share of the growth one piece takes to grow, after its `aGrow`. */
export const BLOOM_FRONT = 0.15

const BLOOM_PARS = /* glsl */ `
attribute vec3 aPivot;
attribute float aGrow;
uniform float uGrowth;
`

// BLOOM_FRONT is not a whole number, so it prints as a GLSL float
const BLOOM_GROW = /* glsl */ `
transformed=aPivot+(transformed-aPivot)*clamp((uGrowth-aGrow)/${BLOOM_FRONT},0.0,1.0);
`

/** The Bloom's material, lit and vertex-coloured as the jungle's undergrowth is, and its growth uniform (0..1). */
export function createBloomMaterial(): { material: THREE.MeshStandardMaterial; growth: { value: number } } {
  const growth = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrowth = growth
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BLOOM_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BLOOM_GROW}`)
  }
  material.customProgramCacheKey = () => 'sc-jungle-bloom'
  return { material, growth }
}
