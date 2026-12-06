import * as THREE from 'three'
import { createRng, hashString } from '@/utils/rng'
import type { WeatherLook } from './weatherPulse'

/**
 * Streaks driven across the view (#798): one instanced quad each, placed and moved in the vertex shader in view space,
 * so a single draw sweeps them past the rider whichever way the camera faces. A weather pulse's sand and snow
 * (`Weather.tsx`) and the crosswind's cloud streamers (#1468, `biomes/sky/CloudStreamers.tsx`) draw with it.
 */
export type StreakLook = Pick<WeatherLook, 'color' | 'opacity' | 'dir' | 'speed' | 'length' | 'width' | 'gust'>

/** Streaks live this deep in the view (world units): close enough to read as driven past the rider, never on the lens. */
const DEPTH = { near: 6, far: 170 } as const

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uHalfExtent; // tan(fov / 2) × aspect, tan(fov / 2): the view's half size at depth 1
  uniform vec2 uDir;
  uniform vec4 uMotion; // speed, length, width, gust
  attribute vec4 aSeed;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    float depth = mix(${DEPTH.near.toFixed(1)}, ${DEPTH.far.toFixed(1)}, aSeed.z * aSeed.z);
    float speed = uMotion.x * (1.0 + uMotion.w * (aSeed.w - 0.5) * 2.0);
    // Across the view in screen units (-1.2..1.2 wraps), so a near streak sweeps past faster than a far one
    vec2 travel = uDir * speed * uTime / (depth * uHalfExtent);
    vec2 screen = mod(aSeed.xy * 2.4 + travel + 1.2, 2.4) - 1.2;
    vec3 centre = vec3(screen * uHalfExtent * depth, -depth);
    vec2 side = vec2(-uDir.y, uDir.x);
    vec3 corner = centre + vec3(uDir * position.x * uMotion.y + side * position.y * uMotion.z, 0.0);
    gl_Position = projectionMatrix * vec4(corner, 1.0);
    vUv = position.xy + 0.5;
    vec2 edge = smoothstep(1.2, 1.0, abs(screen));
    vAlpha = edge.x * edge.y * smoothstep(${DEPTH.near.toFixed(1)}, ${(DEPTH.near * 2.5).toFixed(1)}, depth);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    float along = vUv.x * (1.0 - smoothstep(0.85, 1.0, vUv.x));
    float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
    gl_FragColor = vec4(uColor, uOpacity * vAlpha * along * across);
  }
`

/** `count` quads at 0 instances, their seeds fixed by `seedKey`: the same streaks every run, so a screenshot is the same on any runner. */
export function createStreakGeometry(count: number, seedKey: string): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const rng = createRng(hashString(seedKey))
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = 0
  return geometry
}

/** The streaks' material: `uDir` (on screen, normalised here) and `uTime` are the caller's to drive each frame. */
export function createStreakMaterial(look: StreakLook): THREE.ShaderMaterial {
  const [dx, dy] = look.dir
  const len = Math.hypot(dx, dy)
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uHalfExtent: { value: new THREE.Vector2(1, 1) },
      uDir: { value: new THREE.Vector2(dx / len, dy / len) },
      uMotion: { value: new THREE.Vector4(look.speed, look.length, look.width, look.gust) },
      uColor: { value: new THREE.Color(look.color) },
      uOpacity: { value: look.opacity },
    },
    transparent: true,
    depthWrite: false,
  })
}

/** Each frame: the streaks' clock and the view's half size at depth 1 from the camera's fov and aspect. */
export function stepStreaks(material: THREE.ShaderMaterial, camera: THREE.Camera, time: number) {
  const u = material.uniforms
  u.uTime.value = time
  const perspective = camera as THREE.PerspectiveCamera
  const halfY = Math.tan(THREE.MathUtils.degToRad(perspective.fov) / 2)
  u.uHalfExtent.value.set(halfY * perspective.aspect, halfY)
}
